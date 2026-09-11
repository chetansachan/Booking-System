import type { Pool, PoolClient } from 'pg';
import type { EventEnvelope } from '@app/contracts';
import type { Booking } from './booking.entity';
import { BookingConflictError, BookingNotFoundError, type BookingStore } from './booking.store';
import type { OutboxRecord, OutboxStatus, OutboxStore } from '../outbox/outbox.types';

interface BookingRow {
  id: string;
  user_id: string;
  user_email: string;
  resource_id: string;
  resource_name: string;
  start_at: Date;
  end_at: Date;
  status: Booking['status'];
  idempotency_key: string | null;
  created_at: Date;
  cancelled_at: Date | null;
  cancel_reason: string | null;
}

interface OutboxRow {
  id: string;
  payload: EventEnvelope<unknown>;
  status: OutboxStatus;
  attempts: number;
  created_at: Date;
  published_at: Date | null;
  next_attempt_at: Date;
  last_error: string | null;
}

const BOOKING_COLUMNS = `
  id, user_id, user_email, resource_id, resource_name,
  start_at, end_at, status, idempotency_key, created_at,
  cancelled_at, cancel_reason
`;

/**
 * Production-grade booking store.
 *
 * The exclusion constraint `no_overlapping_bookings` (see 001_booking_schema.sql)
 * rejects overlapping confirmed ranges even under concurrency. Booking and
 * outbox writes happen in one transaction, so an event can never be published
 * for a booking that rolled back, nor lost for one that committed.
 */
export class PostgresBookingStore implements BookingStore, OutboxStore {
  constructor(private readonly pool: Pool) {}

  async findById(id: string): Promise<Booking | null> {
    const result = await this.pool.query<BookingRow>(
      `SELECT ${BOOKING_COLUMNS} FROM bookings WHERE id = $1`,
      [id],
    );
    return result.rows[0] ? mapBooking(result.rows[0]) : null;
  }

  async findByIdempotencyKey(userId: string, idempotencyKey: string): Promise<Booking | null> {
    const result = await this.pool.query<BookingRow>(
      `SELECT ${BOOKING_COLUMNS} FROM bookings WHERE user_id = $1 AND idempotency_key = $2`,
      [userId, idempotencyKey],
    );
    return result.rows[0] ? mapBooking(result.rows[0]) : null;
  }

  /**
   * A concurrent same-key insert can lose the exclusion check before the
   * winner commits. Give the winner a few milliseconds to become visible.
   */
  private async findCommittedIdempotentBooking(
    userId: string,
    idempotencyKey: string,
  ): Promise<Booking | null> {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const existing = await this.findByIdempotencyKey(userId, idempotencyKey);
      if (existing) return existing;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    return null;
  }

  async listByUser(userId: string): Promise<Booking[]> {
    const result = await this.pool.query<BookingRow>(
      `SELECT ${BOOKING_COLUMNS} FROM bookings WHERE user_id = $1 ORDER BY start_at DESC`,
      [userId],
    );
    return result.rows.map(mapBooking);
  }

  async listAll(): Promise<Booking[]> {
    const result = await this.pool.query<BookingRow>(
      `SELECT ${BOOKING_COLUMNS} FROM bookings ORDER BY start_at DESC`,
    );
    return result.rows.map(mapBooking);
  }

  async listConfirmedBetween(resourceId: string, from: Date, to: Date): Promise<Booking[]> {
    const result = await this.pool.query<BookingRow>(
      `SELECT ${BOOKING_COLUMNS}
       FROM bookings
       WHERE resource_id = $1 AND status = 'CONFIRMED' AND start_at < $3 AND end_at > $2`,
      [resourceId, from, to],
    );
    return result.rows.map(mapBooking);
  }

  async insertWithOutbox(
    booking: Booking,
    event: EventEnvelope<unknown>,
  ): Promise<Booking> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      if (booking.idempotencyKey) {
        // Serialize same-key retries before touching the exclusion/unique
        // indexes. Without this, concurrent retries can deadlock while
        // Postgres checks a range conflict and a unique key in different
        // orders across transactions.
        await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
          `${booking.userId}:${booking.idempotencyKey}`,
        ]);
      }
      await client.query(
        `INSERT INTO bookings (${BOOKING_COLUMNS})
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          booking.id,
          booking.userId,
          booking.userEmail,
          booking.resourceId,
          booking.resourceName,
          booking.startAt,
          booking.endAt,
          booking.status,
          booking.idempotencyKey,
          booking.createdAt,
          booking.cancelledAt,
          booking.cancelReason,
        ],
      );
      await insertOutbox(client, event);
      await client.query('COMMIT');
      return booking;
    } catch (error) {
      await safeRollback(client);
      const code = pgCode(error);

      // An idempotent retry may race the first request: Postgres can report
      // either a unique violation (same key) or an exclusion violation (same
      // range) depending on which index is checked first. If the original
      // booking is now committed, returning it is the correct answer.
      if (
        booking.idempotencyKey &&
        (code === '23505' || code === '23P01' || code === '40P01')
      ) {
        const existing = await this.findCommittedIdempotentBooking(
          booking.userId,
          booking.idempotencyKey,
        );
        if (existing) return existing;
      }

      if (code === '23P01') throw new BookingConflictError();
      throw error;
    } finally {
      client.release();
    }
  }

  async updateWithOutbox(
    booking: Booking,
    event: EventEnvelope<unknown>,
  ): Promise<Booking> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(
        `UPDATE bookings
         SET start_at = $2, end_at = $3, status = $4,
             cancelled_at = $5, cancel_reason = $6
         WHERE id = $1`,
        [
          booking.id,
          booking.startAt,
          booking.endAt,
          booking.status,
          booking.cancelledAt,
          booking.cancelReason,
        ],
      );
      if ((result.rowCount ?? 0) === 0) throw new BookingNotFoundError();
      await insertOutbox(client, event);
      await client.query('COMMIT');
      return booking;
    } catch (error) {
      await safeRollback(client);
      if (pgCode(error) === '23P01') throw new BookingConflictError();
      throw error;
    } finally {
      client.release();
    }
  }

  async claimPending(now: Date, limit: number): Promise<OutboxRecord[]> {
    const result = await this.pool.query<OutboxRow>(
      `WITH claimed AS (
         SELECT id
         FROM outbox_events
         WHERE status = 'PENDING' AND next_attempt_at <= $1
         ORDER BY created_at
         LIMIT $2
         FOR UPDATE SKIP LOCKED
       )
       UPDATE outbox_events AS outbox
       SET attempts = outbox.attempts + 1,
           next_attempt_at = $1::timestamptz + interval '30 seconds'
       FROM claimed
       WHERE outbox.id = claimed.id
       RETURNING outbox.id, outbox.payload, outbox.status, outbox.attempts,
                 outbox.created_at, outbox.published_at, outbox.next_attempt_at,
                 outbox.last_error`,
      [now, limit],
    );
    return result.rows.map(mapOutbox);
  }

  async markPublished(id: string, at: Date): Promise<void> {
    await this.pool.query(
      `UPDATE outbox_events
       SET status = 'PUBLISHED', published_at = $2, last_error = NULL
       WHERE id = $1`,
      [id, at],
    );
  }

  async markAttemptFailed(id: string, error: string, nextAttemptAt: Date): Promise<void> {
    await this.pool.query(
      `UPDATE outbox_events
       SET status = 'PENDING', last_error = $2, next_attempt_at = $3
       WHERE id = $1`,
      [id, error, nextAttemptAt],
    );
  }

  async markDead(id: string, error: string): Promise<void> {
    await this.pool.query(
      `UPDATE outbox_events SET status = 'DEAD', last_error = $2 WHERE id = $1`,
      [id, error],
    );
  }
}

async function insertOutbox(
  client: PoolClient,
  event: EventEnvelope<unknown>,
): Promise<void> {
  await client.query(
    `INSERT INTO outbox_events (id, type, payload, created_at, next_attempt_at)
     VALUES ($1, $2, $3::jsonb, $4, to_timestamp(0))`,
    [event.id, event.type, JSON.stringify(event), new Date(event.occurredAt)],
  );
}

function mapBooking(row: BookingRow): Booking {
  return {
    id: row.id,
    userId: row.user_id,
    userEmail: row.user_email,
    resourceId: row.resource_id,
    resourceName: row.resource_name,
    startAt: row.start_at,
    endAt: row.end_at,
    status: row.status,
    idempotencyKey: row.idempotency_key,
    createdAt: row.created_at,
    cancelledAt: row.cancelled_at,
    cancelReason: row.cancel_reason,
  };
}

function mapOutbox(row: OutboxRow): OutboxRecord {
  return {
    id: row.id,
    event: row.payload,
    status: row.status,
    attempts: row.attempts,
    createdAt: row.created_at,
    publishedAt: row.published_at,
    nextAttemptAt: row.next_attempt_at,
    lastError: row.last_error,
  };
}

async function safeRollback(client: PoolClient): Promise<void> {
  try {
    await client.query('ROLLBACK');
  } catch {
    // The connection may already be unusable; release() handles it.
  }
}

function pgCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
}
