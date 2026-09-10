export interface BookingPolicy {
  /** A booking can be cancelled/rescheduled only at least this many minutes before it starts. */
  cancellationCutoffMinutes: number;
  /** Hard upper bound regardless of a resource's own setting. */
  maxBookingMinutes: number;
}

export const BOOKING_POLICY = Symbol('BOOKING_POLICY');

export const DEFAULT_BOOKING_POLICY: BookingPolicy = {
  cancellationCutoffMinutes: 120,
  maxBookingMinutes: 240,
};
