import type { Resource } from '../../apps/booking/src/resources/resource';
import type { Booking } from '../../apps/booking/src/bookings/booking.entity';

export const RESOURCE_ID = '11111111-1111-4111-8111-111111111111';
export const OTHER_RESOURCE_ID = '22222222-2222-4222-8222-222222222222';

/** Monday 2026-11-02, 05:30 in Asia/Kolkata. */
export const NOW = '2026-11-02T00:00:00.000Z';

export function kolkataResource(overrides: Partial<Resource> = {}): Resource {
  return {
    id: RESOURCE_ID,
    name: 'Dr. Meera Nair',
    type: 'DOCTOR',
    timezone: 'Asia/Kolkata',
    slotMinutes: 30,
    maxBookingMinutes: 120,
    active: true,
    availabilityRules: [{ dayOfWeek: 1, start: '09:00', end: '11:00' }],
    ...overrides,
  };
}

export function makeBooking(overrides: Partial<Booking> = {}): Booking {
  const startAt = new Date('2026-11-02T03:30:00.000Z'); // 09:00 IST
  return {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    userId: 'user-1',
    userEmail: 'user@example.com',
    resourceId: RESOURCE_ID,
    resourceName: 'Dr. Meera Nair',
    startAt,
    endAt: new Date(startAt.getTime() + 30 * 60_000),
    status: 'CONFIRMED',
    idempotencyKey: null,
    createdAt: new Date('2026-11-01T00:00:00.000Z'),
    cancelledAt: null,
    cancelReason: null,
    ...overrides,
  };
}

/** 09:00-09:30 IST on the fixture Monday. */
export const SLOT_0900 = {
  startAt: '2026-11-02T03:30:00.000Z',
  endAt: '2026-11-02T04:00:00.000Z',
};

/** 09:30-10:00 IST. */
export const SLOT_0930 = {
  startAt: '2026-11-02T04:00:00.000Z',
  endAt: '2026-11-02T04:30:00.000Z',
};

/** 10:00-10:30 IST. */
export const SLOT_1000 = {
  startAt: '2026-11-02T04:30:00.000Z',
  endAt: '2026-11-02T05:00:00.000Z',
};
