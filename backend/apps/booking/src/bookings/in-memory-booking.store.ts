import { Injectable } from '@nestjs/common';
import type { EventEnvelope } from '@app/contracts';
import type { Booking } from './booking.entity';
import { overlaps } from './booking.entity';
import { BookingConflictError, BookingNotFoundError, type BookingStore } from './booking.store';
import type { OutboxRecord, OutboxStatus, OutboxStore } from '../outbox/outbox.types';

/**
 * Test/reference store that reproduces the guarantees of the Postgres schema:
 * - the check-and-insert is serialized (like the exclusion constraint),
 * - `(userId, idempotencyKey)` is unique,
 * - booking and outbox writes commit together.
 *
 * It is also a working outbox store, so the relay can be tested without a
 * broker or database.
 */
@Injectable()
export class InMemoryBookingStore implements BookingStore, OutboxStore {
  private readonly bookings = new Map<string, Booking>();
  private readonly outbox = new Map<string, OutboxRecord>();
  private tail: Promise<void> = Promise.resolve();

  async findById(id: string): Promise<Booking | null> {
    const booking = this.bookings.get(id);
    return booking ? cloneBooking(booking) : null;
  }

  async findByIdempotencyKey(userId: string, idempotencyKey: string): Promise<Booking | null> {
    for (const booking of this.bookings.values()) {
      if (booking.userId === userId && booking.idempotencyKey === idempotencyKey) {
        return cloneBooking(booking);
      }
    }
    return null;
  }

  async listByUser(userId: string): Promise<Booking[]> {
    return [...this.bookings.values()]
      .filter((booking) => booking.userId === userId)
      .sort((a, b) => b.startAt.getTime() - a.startAt.getTime())
      .map(cloneBooking);
  }

  async listAll(): Promise<Booking[]> {
    return [...this.bookings.values()]
      .sort((a, b) => b.startAt.getTime() - a.startAt.getTime())
      .map(cloneBooking);
  }

  async listConfirmedBetween(resourceId: string, from: Date, to: Date): Promise<Booking[]> {
    return [...this.bookings.values()]
      .filter(
        (booking) =>
          booking.resourceId === resourceId &&
          booking.status === 'CONFIRMED' &&
          booking.startAt.getTime() < to.getTime() &&
          booking.endAt.getTime() > from.getTime(),
      )
      .map(cloneBooking);
  }

  async insertWithOutbox(
    booking: Booking,
    event: EventEnvelope<unknown>,
  ): Promise<Booking> {
    return this.exclusive(() => {
      if (booking.idempotencyKey) {
        const existing = [...this.bookings.values()].find(
          (candidate) =>
            candidate.userId === booking.userId &&
            candidate.idempotencyKey === booking.idempotencyKey,
        );
        if (existing) return cloneBooking(existing);
      }

      const conflict = [...this.bookings.values()].find(
        (candidate) =>
          candidate.status === 'CONFIRMED' &&
          candidate.resourceId === booking.resourceId &&
          overlaps(candidate, booking),
      );
      if (conflict) throw new BookingConflictError();

      this.bookings.set(booking.id, cloneBooking(booking));
      this.insertOutboxRecord(event);
      return cloneBooking(booking);
    });
  }

  async updateWithOutbox(
    booking: Booking,
    event: EventEnvelope<unknown>,
  ): Promise<Booking> {
    return this.exclusive(() => {
      const current = this.bookings.get(booking.id);
      if (!current) throw new BookingNotFoundError();

      const conflict = [...this.bookings.values()].find(
        (candidate) =>
          candidate.id !== booking.id &&
          candidate.status === 'CONFIRMED' &&
          candidate.resourceId === booking.resourceId &&
          overlaps(candidate, booking),
      );
      if (conflict) throw new BookingConflictError();

      this.bookings.set(booking.id, cloneBooking(booking));
      this.insertOutboxRecord(event);
      return cloneBooking(booking);
    });
  }

  async claimPending(now: Date, limit: number): Promise<OutboxRecord[]> {
    return this.exclusive(() => {
      const due = [...this.outbox.values()]
        .filter(
          (record) => record.status === 'PENDING' && record.nextAttemptAt.getTime() <= now.getTime(),
        )
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .slice(0, Math.max(0, limit));

      return due.map((record) => {
        const claimed: OutboxRecord = {
          ...record,
          attempts: record.attempts + 1,
          nextAttemptAt: new Date(now.getTime() + 30_000),
        };
        this.outbox.set(record.id, claimed);
        return cloneRecord(claimed);
      });
    });
  }

  async markPublished(id: string, at: Date): Promise<void> {
    await this.exclusive(() => {
      const record = this.outbox.get(id);
      if (!record) return;
      this.outbox.set(id, { ...record, status: 'PUBLISHED', publishedAt: new Date(at) });
    });
  }

  async markAttemptFailed(id: string, error: string, nextAttemptAt: Date): Promise<void> {
    await this.exclusive(() => {
      const record = this.outbox.get(id);
      if (!record) return;
      this.outbox.set(id, {
        ...record,
        status: 'PENDING',
        lastError: error,
        nextAttemptAt: new Date(nextAttemptAt),
      });
    });
  }

  async markDead(id: string, error: string): Promise<void> {
    await this.exclusive(() => {
      const record = this.outbox.get(id);
      if (!record) return;
      this.outbox.set(id, { ...record, status: 'DEAD', lastError: error });
    });
  }

  snapshot(): OutboxRecord[] {
    return [...this.outbox.values()].map(cloneRecord);
  }

  /** Test hook: number of persisted bookings. */
  count(): number {
    return this.bookings.size;
  }

  private insertOutboxRecord(event: EventEnvelope<unknown>): void {
    const status: OutboxStatus = 'PENDING';
    this.outbox.set(event.id, {
      id: event.id,
      event,
      status,
      attempts: 0,
      createdAt: new Date(event.occurredAt),
      publishedAt: null,
      nextAttemptAt: new Date(0),
      lastError: null,
    });
  }

  /** Serializes a critical section, emulating a database transaction/lock. */
  private async exclusive<T>(fn: () => T): Promise<T> {
    const previous = this.tail;
    let release!: () => void;
    this.tail = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      return fn();
    } finally {
      release();
    }
  }
}

function cloneBooking(booking: Booking): Booking {
  return {
    ...booking,
    startAt: new Date(booking.startAt),
    endAt: new Date(booking.endAt),
    createdAt: new Date(booking.createdAt),
    cancelledAt: booking.cancelledAt ? new Date(booking.cancelledAt) : null,
  };
}

function cloneRecord(record: OutboxRecord): OutboxRecord {
  return {
    ...record,
    createdAt: new Date(record.createdAt),
    publishedAt: record.publishedAt ? new Date(record.publishedAt) : null,
    nextAttemptAt: new Date(record.nextAttemptAt),
    event: structuredClone(record.event),
  };
}
