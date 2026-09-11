import type { EventEnvelope } from '@app/contracts';
import type { Booking } from './booking.entity';
import type { OutboxRecord, OutboxStatus, OutboxStore } from '../outbox/outbox.types';

export const BOOKING_STORE = Symbol('BOOKING_STORE');

export class BookingConflictError extends Error {
  constructor(message = 'The requested time range overlaps an existing booking') {
    super(message);
    this.name = 'BookingConflictError';
    Object.setPrototypeOf(this, BookingConflictError.prototype);
  }
}

export class BookingNotFoundError extends Error {
  constructor(message = 'Booking not found') {
    super(message);
    this.name = 'BookingNotFoundError';
    Object.setPrototypeOf(this, BookingNotFoundError.prototype);
  }
}

export interface BookingStore {
  findById(id: string): Promise<Booking | null>;
  findByIdempotencyKey(userId: string, idempotencyKey: string): Promise<Booking | null>;
  listByUser(userId: string): Promise<Booking[]>;
  /** Admin view: every booking, newest first. */
  listAll(): Promise<Booking[]>;
  /** Confirmed bookings overlapping [from, to) for one resource. */
  listConfirmedBetween(resourceId: string, from: Date, to: Date): Promise<Booking[]>;

  /**
   * Inserts the booking and its outbox event in one atomic operation.
   * Returns the existing row when the idempotency key was already used.
   * Throws BookingConflictError when the time range overlaps.
   */
  insertWithOutbox(booking: Booking, event: EventEnvelope<unknown>): Promise<Booking>;

  /** Updates the booking and appends an outbox event atomically. */
  updateWithOutbox(booking: Booking, event: EventEnvelope<unknown>): Promise<Booking>;
}

export interface OutboxInspection {
  snapshot(): OutboxRecord[];
}

export type { OutboxRecord, OutboxStatus, OutboxStore };
