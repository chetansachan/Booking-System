import { apiRequest } from './client';
import type { Booking, CreateBookingInput } from './types';

export async function listMyBookings(): Promise<Booking[]> {
  return apiRequest<Booking[]>('/bookings/me');
}

export async function createBooking(
  input: CreateBookingInput,
  idempotencyKey: string,
): Promise<Booking> {
  return apiRequest<Booking>('/bookings', {
    method: 'POST',
    body: input,
    headers: { 'Idempotency-Key': idempotencyKey },
  });
}

export async function cancelBooking(bookingId: string, reason?: string): Promise<Booking> {
  return apiRequest<Booking>(`/bookings/${bookingId}`, {
    method: 'DELETE',
    body: reason ? { reason } : {},
  });
}

export async function rescheduleBooking(
  bookingId: string,
  startAt: string,
  endAt: string,
): Promise<Booking> {
  return apiRequest<Booking>(`/bookings/${bookingId}/reschedule`, {
    method: 'PATCH',
    body: { startAt, endAt },
  });
}
