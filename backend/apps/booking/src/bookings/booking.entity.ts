import type { BookingStatus, BookingDto } from '@app/contracts';

export interface Booking {
  id: string;
  userId: string;
  userEmail: string;
  resourceId: string;
  resourceName: string;
  startAt: Date;
  endAt: Date;
  status: BookingStatus;
  idempotencyKey: string | null;
  createdAt: Date;
  cancelledAt: Date | null;
  cancelReason: string | null;
}

export function toBookingDto(booking: Booking): BookingDto {
  return {
    id: booking.id,
    userId: booking.userId,
    userEmail: booking.userEmail,
    resourceId: booking.resourceId,
    resourceName: booking.resourceName,
    startAt: booking.startAt.toISOString(),
    endAt: booking.endAt.toISOString(),
    status: booking.status,
    createdAt: booking.createdAt.toISOString(),
    cancelledAt: booking.cancelledAt ? booking.cancelledAt.toISOString() : null,
    cancelReason: booking.cancelReason,
  };
}

export function overlaps(
  a: Pick<Booking, 'startAt' | 'endAt'>,
  b: Pick<Booking, 'startAt' | 'endAt'>,
): boolean {
  return a.startAt.getTime() < b.endAt.getTime() && a.endAt.getTime() > b.startAt.getTime();
}
