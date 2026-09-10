import { randomUUID } from 'node:crypto';
import path from 'node:path';
import type { Pool } from 'pg';
import { FixedClock } from '@app/common';
import {
  EVENT_TYPES,
  type BookingCreatedV1,
  type EventEnvelope,
} from '@app/contracts';
import { PostgresBookingStore } from '../../apps/booking/src/bookings/postgres-booking.store';
import { BookingConflictError } from '../../apps/booking/src/bookings/booking.store';
import type { Booking } from '../../apps/booking/src/bookings/booking.entity';
import { prepareTestDatabase } from '../support/test-db';
import { NOW, SLOT_0900, SLOT_0930, SLOT_1000 } from '../support/fixtures';

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const describeDb = TEST_DATABASE_URL ? describe : describe.skip;

jest.setTimeout(120_000);

function booking(overrides: Partial<Booking> = {}): Booking {
  return {
    id: randomUUID(),
    userId: 'user-1',
    userEmail: 'user@example.com',
    resourceId: 'resource-1',
    resourceName: 'Dr. Meera Nair',
    startAt: new Date(SLOT_0900.startAt),
    endAt: new Date(SLOT_0900.endAt),
    status: 'CONFIRMED',
    idempotencyKey: null,
    createdAt: new Date(NOW),
    cancelledAt: null,
    cancelReason: null,
    ...overrides,
  };
}

function createdEvent(): EventEnvelope<BookingCreatedV1> {
  return {
    id: randomUUID(),
    type: EVENT_TYPES.BOOKING_CREATED,
    version: 1,
    occurredAt: NOW,
    correlationId: 'corr-db',
    data: {
      bookingId: 'ignored',
      userId: 'user-1',
      userEmail: 'user@example.com',
      resourceId: 'resource-1',
      resourceName: 'Dr. Meera Nair',
      timezone: 'Asia/Kolkata',
      startAt: SLOT_0900.startAt,
      endAt: SLOT_0900.endAt,
    },
  };
}

describeDb('PostgresBookingStore (integration)', () => {
  let pool: Pool;
  let store: PostgresBookingStore;
  let clock: FixedClock;

  beforeAll(async () => {
    pool = await prepareTestDatabase(
      TEST_DATABASE_URL ?? '',
      path.resolve(__dirname, '../../apps/booking/sql/001_booking_schema.sql'),
    );
    store = new PostgresBookingStore(pool);
    clock = new FixedClock(NOW);
  });

  beforeEach(async () => {
    await pool.query('TRUNCATE TABLE outbox_events, bookings');
  });

  afterAll(async () => {
    if (pool) await pool.end();
  });

  async function count(sql: string, params: unknown[] = []): Promise<number> {
    const result = await pool.query<{ count: string }>(sql, params);
    return Number(result.rows[0]?.count ?? 0);
  }

  it('lets exactly one of 20 concurrent inserts win the same slot', async () => {
    const attempts = Array.from({ length: 20 }, (_, index) =>
      store.insertWithOutbox(
        booking({
          userId: `user-${index}`,
          userEmail: `user-${index}@example.com`,
        }),
        createdEvent(),
      ),
    );

    const results = await Promise.allSettled(attempts);
    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter(
      (result): result is PromiseRejectedResult => result.status === 'rejected',
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(19);
    for (const result of rejected) {
      expect(result.reason).toBeInstanceOf(BookingConflictError);
    }

    expect(await count('SELECT count(*) FROM bookings')).toBe(1);
    expect(await count('SELECT count(*) FROM outbox_events')).toBe(1);
    expect(await count("SELECT count(*) FROM outbox_events WHERE status = 'PENDING'")).toBe(1);
  });

  it('collapses concurrent retries with the same idempotency key', async () => {
    const attempts = Array.from({ length: 10 }, () =>
      store.insertWithOutbox(
        booking({ idempotencyKey: 'checkout-retry' }),
        createdEvent(),
      ),
    );

    const results = await Promise.all(attempts);

    expect(new Set(results.map((result) => result.id)).size).toBe(1);
    expect(await count('SELECT count(*) FROM bookings')).toBe(1);
    expect(await count('SELECT count(*) FROM outbox_events')).toBe(1);
  });

  it('rolls back the outbox row when the booking violates the exclusion constraint', async () => {
    await store.insertWithOutbox(booking(), createdEvent());

    const failedEvent = createdEvent();
    const overlap = booking({ userId: 'user-2' });
    await expect(store.insertWithOutbox(overlap, failedEvent)).rejects.toBeInstanceOf(
      BookingConflictError,
    );

    expect(await count('SELECT count(*) FROM bookings')).toBe(1);
    expect(await count('SELECT count(*) FROM outbox_events WHERE id = $1', [failedEvent.id])).toBe(
      0,
    );
  });

  it('allows adjacent bookings', async () => {
    await store.insertWithOutbox(booking(), createdEvent());
    const adjacent = await store.insertWithOutbox(
      booking({ startAt: new Date(SLOT_0930.startAt), endAt: new Date(SLOT_0930.endAt) }),
      createdEvent(),
    );

    expect(adjacent.id).toBeTruthy();
    expect(await count('SELECT count(*) FROM bookings')).toBe(2);
  });

  it('returns only overlapping confirmed bookings at the boundaries', async () => {
    await store.insertWithOutbox(booking(), createdEvent());
    await store.insertWithOutbox(
      booking({ startAt: new Date(SLOT_0930.startAt), endAt: new Date(SLOT_0930.endAt) }),
      createdEvent(),
    );

    const between = await store.listConfirmedBetween(
      'resource-1',
      new Date(SLOT_0930.startAt),
      new Date(SLOT_1000.endAt),
    );

    expect(between).toHaveLength(1);
    expect(between[0]?.startAt.toISOString()).toBe(SLOT_0930.startAt);

    const left = await store.listConfirmedBetween(
      'resource-1',
      new Date(SLOT_0900.startAt),
      new Date(SLOT_0930.startAt),
    );
    expect(left.map((row) => row.startAt.toISOString())).toEqual([SLOT_0900.startAt]);
  });

  it('rejects an update that would overlap and leaves the current row untouched', async () => {
    const first = booking({
      startAt: new Date(SLOT_1000.startAt),
      endAt: new Date(SLOT_1000.endAt),
    });
    await store.insertWithOutbox(first, createdEvent());
    await store.insertWithOutbox(
      booking({ startAt: new Date(SLOT_0930.startAt), endAt: new Date(SLOT_0930.endAt) }),
      createdEvent(),
    );

    const conflicting: Booking = {
      ...first,
      startAt: new Date(SLOT_0930.startAt),
      endAt: new Date(SLOT_0930.endAt),
    };
    const outboxBefore = await count('SELECT count(*) FROM outbox_events');
    const badEvent = createdEvent();

    await expect(store.updateWithOutbox(conflicting, badEvent)).rejects.toBeInstanceOf(
      BookingConflictError,
    );

    const row = await pool.query<{ start_at: Date }>(
      'SELECT start_at FROM bookings WHERE id = $1',
      [first.id],
    );
    expect(row.rows[0]?.start_at.toISOString()).toBe(SLOT_1000.startAt);
    expect(await count('SELECT count(*) FROM outbox_events')).toBe(outboxBefore);
    expect(await count('SELECT count(*) FROM outbox_events WHERE id = $1', [badEvent.id])).toBe(0);
  });

  it('claims each outbox row exactly once across concurrent relay instances', async () => {
    for (let index = 0; index < 6; index += 1) {
      await store.insertWithOutbox(
        booking({
          resourceId: `resource-${index}`,
          idempotencyKey: `key-${index}`,
        }),
        createdEvent(),
      );
    }

    const other = new PostgresBookingStore(pool);
    const [first, second] = await Promise.all([
      store.claimPending(clock.now(), 3),
      other.claimPending(clock.now(), 3),
    ]);

    const ids = [...first, ...second].map((record) => record.id);
    expect(ids).toHaveLength(6);
    expect(new Set(ids).size).toBe(6);
    expect(first.every((record) => record.attempts === 1)).toBe(true);
    expect(second.every((record) => record.attempts === 1)).toBe(true);

    for (const record of [...first, ...second]) {
      await store.markPublished(record.id, clock.now());
    }

    const after = await store.claimPending(clock.now(), 20);
    expect(after).toEqual([]);
  });

  it('scopes idempotency keys per user', async () => {
    const first = await store.insertWithOutbox(
      booking({ userId: 'user-a', resourceId: 'resource-a', idempotencyKey: 'same' }),
      createdEvent(),
    );
    const second = await store.insertWithOutbox(
      booking({ userId: 'user-b', resourceId: 'resource-b', idempotencyKey: 'same' }),
      createdEvent(),
    );

    expect(first.id).not.toBe(second.id);
    expect(await count('SELECT count(*) FROM bookings')).toBe(2);
  });
});
