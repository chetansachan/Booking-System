import { FixedClock } from '@app/common';
import { DomainError } from '@app/contracts';
import { AvailabilityService } from './availability.service';
import {
  NOW,
  kolkataResource,
  makeBooking,
  RESOURCE_ID,
  SLOT_0900,
  SLOT_0930,
  SLOT_1000,
} from '../../../../test/support/fixtures';

const NY_SPRING_FORWARD = '2026-03-08';
const NY_FALL_BACK = '2026-11-01';

describe('AvailabilityService', () => {
  let clock: FixedClock;
  let service: AvailabilityService;

  beforeEach(() => {
    clock = new FixedClock(NOW);
    service = new AvailabilityService(clock);
  });

  it('generates aligned slots for the weekday rule', () => {
    const slots = service.getSlots(kolkataResource(), '2026-11-02', []);

    expect(slots).toHaveLength(4);
    expect(slots.map((slot) => slot.startAt)).toEqual([
      SLOT_0900.startAt,
      SLOT_0930.startAt,
      SLOT_1000.startAt,
      '2026-11-02T05:00:00.000Z',
    ]);
    expect(slots.every((slot) => slot.available)).toBe(true);
    expect(slots[0]).toEqual({ ...SLOT_0900, available: true });
  });

  it('marks only the overlapping slot unavailable', () => {
    const booking = makeBooking({ startAt: new Date(SLOT_0930.startAt), endAt: new Date(SLOT_0930.endAt) });

    const slots = service.getSlots(kolkataResource(), '2026-11-02', [booking]);

    expect(slots.find((slot) => slot.startAt === SLOT_0900.startAt)?.available).toBe(true);
    expect(slots.find((slot) => slot.startAt === SLOT_0930.startAt)?.available).toBe(false);
    expect(slots.find((slot) => slot.startAt === SLOT_1000.startAt)?.available).toBe(true);
  });

  it('treats an adjacent booking as non-overlapping', () => {
    const booking = makeBooking();

    const slots = service.getSlots(kolkataResource(), '2026-11-02', [booking]);

    expect(slots[0]?.available).toBe(false); // 09:00-09:30 is booked
    expect(slots[1]?.available).toBe(true); // 09:30 starts exactly at its end
  });

  it('ignores cancelled bookings', () => {
    const cancelled = makeBooking({ status: 'CANCELLED', cancelledAt: new Date(NOW) });

    const slots = service.getSlots(kolkataResource(), '2026-11-02', [cancelled]);

    expect(slots.every((slot) => slot.available)).toBe(true);
  });

  it('marks slots that have already started as unavailable', () => {
    clock.set('2026-11-02T04:15:00.000Z'); // 09:45 IST

    const slots = service.getSlots(kolkataResource(), '2026-11-02', [], clock.now());

    expect(slots.find((slot) => slot.startAt === SLOT_0900.startAt)?.available).toBe(false);
    expect(slots.find((slot) => slot.startAt === SLOT_0930.startAt)?.available).toBe(false);
    expect(slots.find((slot) => slot.startAt === SLOT_1000.startAt)?.available).toBe(true);
  });

  it('treats a slot starting exactly now as unavailable', () => {
    const slots = service.getSlots(kolkataResource(), '2026-11-02', [], new Date(SLOT_0900.startAt));

    expect(slots[0]?.available).toBe(false);
  });

  it('returns an empty list when no rule matches the weekday', () => {
    const slots = service.getSlots(kolkataResource(), '2026-11-03', []); // Tuesday

    expect(slots).toEqual([]);
  });

  it('rejects a malformed date', () => {
    expect(() => service.getSlots(kolkataResource(), '02-11-2026', [])).toThrow(DomainError);
    expect(() => service.getSlots(kolkataResource(), '2026-02-30', [])).toThrow(
      /Invalid date/,
    );
  });

  it('rejects an invalid timezone', () => {
    expect(() =>
      service.getSlots(kolkataResource({ timezone: 'Mars/Olympus' }), '2026-11-02', []),
    ).toThrow(/Invalid date/);
  });

  it('rejects a malformed availability rule', () => {
    const resource = kolkataResource({
      availabilityRules: [{ dayOfWeek: 1, start: '9:00', end: '11:00' }],
    });

    expect(() => service.getSlots(resource, '2026-11-02', [])).toThrow(/invalid availability rule/);
  });

  it('handles the spring-forward DST boundary in America/New_York', () => {
    const resource = kolkataResource({
      timezone: 'America/New_York',
      slotMinutes: 30,
      availabilityRules: [{ dayOfWeek: 7, start: '01:00', end: '04:00' }],
    });

    const slots = service.getSlots(resource, NY_SPRING_FORWARD, []);

    // 02:00-03:00 local does not exist, so only four 30-minute slots remain.
    expect(slots.map((slot) => slot.startAt)).toEqual([
      '2026-03-08T06:00:00.000Z', // 01:00 EST
      '2026-03-08T06:30:00.000Z', // 01:30 EST
      '2026-03-08T07:00:00.000Z', // 03:00 EDT
      '2026-03-08T07:30:00.000Z', // 03:30 EDT
    ]);
  });

  it('handles the fall-back DST boundary in America/New_York', () => {
    const resource = kolkataResource({
      timezone: 'America/New_York',
      slotMinutes: 30,
      availabilityRules: [{ dayOfWeek: 7, start: '01:00', end: '04:00' }],
    });

    const slots = service.getSlots(resource, NY_FALL_BACK, []);

    // The 01:00-02:00 local hour happens twice; both instants are bookable.
    expect(slots).toHaveLength(8);
    expect(slots.map((slot) => slot.startAt)).toEqual([
      '2026-11-01T05:00:00.000Z',
      '2026-11-01T05:30:00.000Z',
      '2026-11-01T06:00:00.000Z',
      '2026-11-01T06:30:00.000Z',
      '2026-11-01T07:00:00.000Z',
      '2026-11-01T07:30:00.000Z',
      '2026-11-01T08:00:00.000Z',
      '2026-11-01T08:30:00.000Z',
    ]);
    expect(new Set(slots.map((slot) => slot.startAt)).size).toBe(8);
  });

  it('supports an overnight window without leaking next-day slots', () => {
    const resource = kolkataResource({
      slotMinutes: 60,
      availabilityRules: [{ dayOfWeek: 1, start: '22:00', end: '00:00' }],
    });

    const slots = service.getSlots(resource, '2026-11-02', []);

    expect(slots.map((slot) => slot.startAt)).toEqual([
      '2026-11-02T16:30:00.000Z', // 22:00 IST
      '2026-11-02T17:30:00.000Z', // 23:00 IST
    ]);
  });

  it('deduplicates slots produced by overlapping rules', () => {
    const resource = kolkataResource({
      availabilityRules: [
        { dayOfWeek: 1, start: '09:00', end: '10:00' },
        { dayOfWeek: 1, start: '09:30', end: '10:30' },
      ],
    });

    const slots = service.getSlots(resource, '2026-11-02', []);

    expect(slots.map((slot) => slot.startAt)).toEqual([
      SLOT_0900.startAt,
      SLOT_0930.startAt,
      SLOT_1000.startAt,
    ]);
  });

  it('sorts slots by instant when multiple rules are configured', () => {
    const resource = kolkataResource({
      availabilityRules: [
        { dayOfWeek: 1, start: '14:00', end: '14:30' },
        { dayOfWeek: 1, start: '09:00', end: '09:30' },
      ],
    });

    const slots = service.getSlots(resource, '2026-11-02', []);

    expect(slots.map((slot) => slot.startAt)).toEqual([
      '2026-11-02T03:30:00.000Z',
      '2026-11-02T08:30:00.000Z',
    ]);
  });

  it('does not mutate the booking list passed in', () => {
    const booking = makeBooking({ resourceId: RESOURCE_ID });
    const bookings = [booking];

    service.getSlots(kolkataResource(), '2026-11-02', bookings);

    expect(bookings).toHaveLength(1);
    expect(booking.status).toBe('CONFIRMED');
  });
});
