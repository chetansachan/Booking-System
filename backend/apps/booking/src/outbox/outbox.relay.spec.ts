import { FixedClock, type EventPublisher } from '@app/common';
import {
  EVENT_TYPES,
  type BookingCreatedV1,
  type EventEnvelope,
} from '@app/contracts';
import { InMemoryBookingStore } from '../bookings/in-memory-booking.store';
import { OutboxRelay } from './outbox.relay';
import { DEFAULT_OUTBOX_OPTIONS, type OutboxOptions } from './outbox.types';
import {
  NOW,
  SLOT_0900,
  SLOT_0930,
  SLOT_1000,
  makeBooking,
} from '../../../../test/support/fixtures';

class RecordingPublisher implements EventPublisher {
  readonly published: string[] = [];
  failures = 0;
  delayMs = 0;

  async publish(event: EventEnvelope<unknown>): Promise<void> {
    if (this.delayMs > 0) await new Promise((resolve) => setTimeout(resolve, this.delayMs));
    if (this.failures > 0) {
      this.failures -= 1;
      throw new Error('broker unavailable');
    }
    this.published.push(event.id);
  }
}

function envelope(id: string): EventEnvelope<BookingCreatedV1> {
  return {
    id,
    type: EVENT_TYPES.BOOKING_CREATED,
    version: 1,
    occurredAt: NOW,
    correlationId: 'corr-1',
    data: {
      bookingId: `booking-${id}`,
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

describe('OutboxRelay', () => {
  let clock: FixedClock;
  let store: InMemoryBookingStore;
  let publisher: RecordingPublisher;
  let relay: OutboxRelay;

  const options: OutboxOptions = {
    ...DEFAULT_OUTBOX_OPTIONS,
    batchSize: 10,
    maxAttempts: 3,
    retryBaseMs: 100,
    leaseMs: 30_000,
  };

  beforeEach(() => {
    clock = new FixedClock(NOW);
    store = new InMemoryBookingStore();
    publisher = new RecordingPublisher();
    relay = new OutboxRelay(store, publisher, clock, options);
  });

  async function seed(count: number): Promise<void> {
    const slots = [SLOT_0900, SLOT_0930, SLOT_1000];
    for (let index = 0; index < count; index += 1) {
      const slot = slots[index % slots.length];
      if (!slot) throw new Error('not enough fixture slots');
      await store.insertWithOutbox(
        makeBooking({
          id: `bbbbbbbb-bbbb-4bbb-8bbb-${String(index).padStart(12, '0')}`,
          startAt: new Date(slot.startAt),
          endAt: new Date(slot.endAt),
        }),
        envelope(`evt-${index}`),
      );
    }
  }

  it('publishes pending records and marks them published', async () => {
    await seed(2);

    const result = await relay.runOnce();

    expect(result).toEqual({ published: 2, retried: 0, deadLettered: 0 });
    expect(publisher.published).toEqual(['evt-0', 'evt-1']);
    expect(store.snapshot().every((row) => row.status === 'PUBLISHED')).toBe(true);
    expect(store.snapshot()[0]?.publishedAt).toEqual(new Date(NOW));
  });

  it('does not publish an already published event twice', async () => {
    await seed(1);

    await relay.runOnce();
    const second = await relay.runOnce();

    expect(second).toEqual({ published: 0, retried: 0, deadLettered: 0 });
    expect(publisher.published).toEqual(['evt-0']);
  });

  it('retries a failed publish with backoff and eventually succeeds', async () => {
    await seed(1);
    publisher.failures = 1;

    const first = await relay.runOnce();
    expect(first).toEqual({ published: 0, retried: 1, deadLettered: 0 });

    const pending = store.snapshot()[0];
    expect(pending?.status).toBe('PENDING');
    expect(pending?.attempts).toBe(1);
    expect(pending?.lastError).toBe('broker unavailable');
    expect(pending?.nextAttemptAt.getTime()).toBeGreaterThan(Date.parse(NOW));

    // Before the backoff elapses the record is not claimed.
    const tooEarly = await relay.runOnce(new Date(Date.parse(NOW) + 50));
    expect(tooEarly).toEqual({ published: 0, retried: 0, deadLettered: 0 });
    expect(publisher.published).toEqual([]);

    const retried = await relay.runOnce(new Date(Date.parse(NOW) + 1000));
    expect(retried).toEqual({ published: 1, retried: 0, deadLettered: 0 });
    expect(publisher.published).toEqual(['evt-0']);
  });

  it('dead-letters a record after maxAttempts', async () => {
    await seed(1);
    publisher.failures = 3;

    const first = await relay.runOnce();
    expect(first.retried).toBe(1);
    const second = await relay.runOnce(new Date(Date.parse(NOW) + 1000));
    expect(second.retried).toBe(1);
    const third = await relay.runOnce(new Date(Date.parse(NOW) + 3000));
    expect(third).toEqual({ published: 0, retried: 0, deadLettered: 1 });

    const record = store.snapshot()[0];
    expect(record?.status).toBe('DEAD');
    expect(record?.attempts).toBe(3);
    expect(record?.lastError).toBe('broker unavailable');
    expect(publisher.published).toEqual([]);

    const after = await relay.runOnce(new Date(Date.parse(NOW) + 60_000));
    expect(after.published).toBe(0);
  });

  it('leaves the event pending when the broker is down', async () => {
    await seed(1);
    publisher.failures = 1;

    await relay.runOnce();

    expect(store.snapshot()).toHaveLength(1);
    expect(store.snapshot()[0]?.status).toBe('PENDING');
  });

  it('respects the batch size', async () => {
    await seed(3);
    const smallRelay = new OutboxRelay(store, publisher, clock, { ...options, batchSize: 2 });

    const result = await smallRelay.runOnce();

    expect(result.published).toBe(2);
    expect(store.snapshot().filter((row) => row.status === 'PUBLISHED')).toHaveLength(2);
  });

  it('does not double-publish when two relay instances run at the same time', async () => {
    await seed(2);
    publisher.delayMs = 10;

    const [first, second] = await Promise.all([
      relay.runOnce(new Date(NOW)),
      relay.runOnce(new Date(NOW)),
    ]);

    expect(first.published + second.published).toBe(2);
    expect(publisher.published.sort()).toEqual(['evt-0', 'evt-1']);
  });
});
