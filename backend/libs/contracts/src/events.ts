import type { EventType } from './patterns';

/**
 * Stable envelope for every event crossing a service boundary.
 *
 * `id` is the idempotency key for consumers. `correlationId` ties every event,
 * RPC call and log line back to the original user action.
 */
export interface EventEnvelope<T> {
  id: string;
  type: EventType | string;
  version: number;
  occurredAt: string;
  correlationId: string;
  data: T;
}

export interface UserRegisteredV1 {
  userId: string;
  email: string;
  displayName: string;
  role: string;
}

export interface BookingCreatedV1 {
  bookingId: string;
  userId: string;
  userEmail: string;
  resourceId: string;
  resourceName: string;
  /** IANA timezone of the resource, so the notifier can render local time. */
  timezone: string;
  startAt: string;
  endAt: string;
}

export interface BookingCancelledV1 {
  bookingId: string;
  userId: string;
  userEmail: string;
  resourceId: string;
  resourceName: string;
  timezone: string;
  startAt: string;
  endAt: string;
  reason: string | null;
  cancelledAt: string;
}

export interface BookingRescheduledV1 {
  bookingId: string;
  userId: string;
  userEmail: string;
  resourceId: string;
  resourceName: string;
  timezone: string;
  previousStartAt: string;
  previousEndAt: string;
  startAt: string;
  endAt: string;
}

export type UserRegisteredEvent = EventEnvelope<UserRegisteredV1>;
export type BookingCreatedEvent = EventEnvelope<BookingCreatedV1>;
export type BookingCancelledEvent = EventEnvelope<BookingCancelledV1>;
export type BookingRescheduledEvent = EventEnvelope<BookingRescheduledV1>;

export type KnownEvent = EventEnvelope<Record<string, unknown>>;
