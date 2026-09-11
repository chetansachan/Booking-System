import { FixedClock } from '@app/common';
import {
  DomainError,
  ERROR_CODES,
  EVENT_TYPES,
  type BookingCreatedV1,
  type BookingDto,
  type BookingRescheduledV1,
  type CreateBookingRequest,
} from '@app/contracts';
import { AvailabilityService } from '../availability/availability.service';
import { InMemoryBookingStore } from './in-memory-booking.store';
import { BookingService } from './booking.service';
import { DEFAULT_BOOKING_POLICY } from './booking.policy';
import { InMemoryResourceRepository } from '../resources/in-memory-resource.repository';
import {
  NOW,
  RESOURCE_ID,
  SLOT_0900,
  SLOT_0930,
  SLOT_1000,
  kolkataResource,
} from '../../../../test/support/fixtures';

describe('BookingService', () => {
  let clock: FixedClock;
  let store: InMemoryBookingStore;
  let resources: InMemoryResourceRepository;
  let service: BookingService;

  beforeEach(() => {
    clock = new FixedClock(NOW);
    store = new InMemoryBookingStore();
    resources = new InMemoryResourceRepository([kolkataResource()]);
    const availability = new AvailabilityService(clock);
    service = new BookingService(
      store,
      resources,
      DEFAULT_BOOKING_POLICY,
      clock,
      availability,
    );
  });

  function create(overrides: Partial<CreateBookingRequest> = {}): Promise<BookingDto> {
    return service.create({
      resourceId: RESOURCE_ID,
      startAt: SLOT_0900.startAt,
      endAt: SLOT_0900.endAt,
      userId: 'user-1',
      userEmail: 'user@example.com',
      ...overrides,
    });
  }

  describe('create', () => {
    it('creates a confirmed booking', async () => {
      const booking = await create();

      expect(booking).toMatchObject({
        userId: 'user-1',
        resourceId: RESOURCE_ID,
        resourceName: 'Dr. Meera Nair',
        startAt: SLOT_0900.startAt,
        endAt: SLOT_0900.endAt,
        status: 'CONFIRMED',
        cancelledAt: null,
      });
      expect(store.count()).toBe(1);
    });

    it('writes the event to the outbox in the same operation', async () => {
      const booking = await create({ correlationId: 'corr-123' });

      const outbox = store.snapshot();
      expect(outbox).toHaveLength(1);
      expect(outbox[0]?.event.type).toBe(EVENT_TYPES.BOOKING_CREATED);
      expect(outbox[0]?.event.version).toBe(1);
      expect(outbox[0]?.event.correlationId).toBe('corr-123');
      expect(outbox[0]?.status).toBe('PENDING');

      const data = outbox[0]?.event.data as BookingCreatedV1;
      expect(data.bookingId).toBe(booking.id);
      expect(data.userEmail).toBe('user@example.com');
      expect(data.resourceName).toBe('Dr. Meera Nair');
      expect(data.timezone).toBe('Asia/Kolkata');
    });

    it('generates a correlation id when none is supplied', async () => {
      await create();

      const event = store.snapshot()[0]?.event;
      expect(event?.correlationId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
      );
    });

    it('returns the original booking when an idempotency key is replayed', async () => {
      const first = await create({ idempotencyKey: 'retry-1' });
      const second = await create({
        idempotencyKey: 'retry-1',
        startAt: SLOT_1000.startAt,
        endAt: '2026-11-02T05:00:00.000Z',
      });

      expect(second.id).toBe(first.id);
      expect(second.startAt).toBe(SLOT_0900.startAt);
      expect(store.count()).toBe(1);
      expect(store.snapshot()).toHaveLength(1);
    });

    it('keeps idempotency keys scoped per user', async () => {
      await create({ idempotencyKey: 'shared-key' });
      await create({
        idempotencyKey: 'shared-key',
        userId: 'user-2',
        userEmail: 'other@example.com',
        startAt: SLOT_0930.startAt,
        endAt: SLOT_1000.endAt,
      });

      expect(store.count()).toBe(2);
    });

    it('rejects an unknown resource', async () => {
      await expect(
        create({ resourceId: '99999999-9999-4999-8999-999999999999' }),
      ).rejects.toMatchObject({ code: ERROR_CODES.NOT_FOUND, status: 404 });
    });

    it('rejects an inactive resource', async () => {
      await resources.save(kolkataResource({ active: false }));

      await expect(create()).rejects.toMatchObject({
        code: ERROR_CODES.RESOURCE_INACTIVE,
        status: 409,
      });
    });

    it('rejects a start time in the past', async () => {
      clock.set('2026-11-02T03:31:00.000Z');

      await expect(create()).rejects.toMatchObject({
        code: ERROR_CODES.VALIDATION_FAILED,
        message: expect.stringContaining('future') as unknown as string,
      });
    });

    it('rejects an end time before the start time', async () => {
      await expect(
        create({ startAt: SLOT_0930.startAt, endAt: SLOT_0900.startAt }),
      ).rejects.toMatchObject({ code: ERROR_CODES.VALIDATION_FAILED });
    });

    it('rejects a start that is not on a slot boundary', async () => {
      await expect(
        create({ startAt: '2026-11-02T03:45:00.000Z', endAt: '2026-11-02T04:15:00.000Z' }),
      ).rejects.toMatchObject({
        code: ERROR_CODES.VALIDATION_FAILED,
        message: expect.stringContaining('align') as unknown as string,
      });
    });

    it('rejects a duration that is not a multiple of the slot size', async () => {
      await expect(
        create({ endAt: '2026-11-02T04:15:00.000Z' }),
      ).rejects.toMatchObject({ code: ERROR_CODES.VALIDATION_FAILED });
    });

    it('rejects a duration above the resource maximum', async () => {
      await expect(
        create({ endAt: '2026-11-02T06:00:00.000Z' }), // 2.5 hours, resource max is 2 hours
      ).rejects.toMatchObject({
        code: ERROR_CODES.VALIDATION_FAILED,
        message: expect.stringContaining('exceed') as unknown as string,
      });
    });

    it('rejects a range that spans two local days', async () => {
      await resources.save(
        kolkataResource({
          slotMinutes: 30,
          maxBookingMinutes: 240,
          availabilityRules: [{ dayOfWeek: 1, start: '22:00', end: '01:00' }],
        }),
      );

      await expect(
        create({
          startAt: '2026-11-02T17:30:00.000Z', // 23:00 IST Monday
          endAt: '2026-11-02T18:30:00.000Z', // 00:00 IST Tuesday
        }),
      ).rejects.toMatchObject({
        code: ERROR_CODES.VALIDATION_FAILED,
        message: expect.stringContaining('same local day') as unknown as string,
      });
    });

    it('rejects a request whose start is outside the availability rules', async () => {
      await expect(
        create({ startAt: '2026-11-02T08:00:00.000Z', endAt: '2026-11-02T08:30:00.000Z' }),
      ).rejects.toMatchObject({ code: ERROR_CODES.VALIDATION_FAILED });
    });

    it('rejects an unavailable slot', async () => {
      await create(); // occupies 09:00-09:30

      await expect(
        create({ startAt: SLOT_0930.startAt, endAt: SLOT_1000.endAt, userId: 'user-2' }),
      ).resolves.toBeDefined();

      await expect(
        create({
          startAt: SLOT_0900.startAt,
          endAt: SLOT_0930.endAt,
          userId: 'user-3',
          userEmail: 'third@example.com',
        }),
      ).rejects.toMatchObject({ code: ERROR_CODES.SLOT_UNAVAILABLE, status: 409 });
    });

    it('rejects an idempotency key that is too long', async () => {
      await expect(create({ idempotencyKey: 'x'.repeat(201) })).rejects.toMatchObject({
        code: ERROR_CODES.VALIDATION_FAILED,
      });
    });
  });

  describe('cancel', () => {
    it('cancels a booking and records the reason', async () => {
      const booking = await create();

      const cancelled = await service.cancel({
        bookingId: booking.id,
        userId: 'user-1',
        role: 'USER',
        reason: '  feeling better  ',
      });

      expect(cancelled.status).toBe('CANCELLED');
      expect(cancelled.cancelReason).toBe('feeling better');
      expect(cancelled.cancelledAt).not.toBeNull();

      const events = store.snapshot();
      expect(events.map((row) => row.event.type)).toEqual([
        EVENT_TYPES.BOOKING_CREATED,
        EVENT_TYPES.BOOKING_CANCELLED,
      ]);
    });

    it('rejects cancellation by another regular user', async () => {
      const booking = await create();

      await expect(
        service.cancel({ bookingId: booking.id, userId: 'user-2', role: 'USER' }),
      ).rejects.toMatchObject({ code: ERROR_CODES.FORBIDDEN, status: 403 });
    });

    it('allows an admin to cancel any booking', async () => {
      const booking = await create();

      const cancelled = await service.cancel({
        bookingId: booking.id,
        userId: 'admin-1',
        role: 'ADMIN',
      });

      expect(cancelled.status).toBe('CANCELLED');
    });

    it('allows cancellation exactly at the cutoff', async () => {
      const booking = await create();
      clock.set('2026-11-02T01:30:00.000Z'); // exactly 2h before 03:30Z

      const cancelled = await service.cancel({
        bookingId: booking.id,
        userId: 'user-1',
        role: 'USER',
      });

      expect(cancelled.status).toBe('CANCELLED');
    });

    it('rejects cancellation after the cutoff', async () => {
      const booking = await create();
      clock.set('2026-11-02T01:30:00.001Z');

      await expect(
        service.cancel({ bookingId: booking.id, userId: 'user-1', role: 'USER' }),
      ).rejects.toMatchObject({
        code: ERROR_CODES.CANCELLATION_CUTOFF_PASSED,
        status: 422,
      });
    });

    it('rejects cancelling an already cancelled booking', async () => {
      const booking = await create();
      await service.cancel({ bookingId: booking.id, userId: 'user-1', role: 'USER' });

      await expect(
        service.cancel({ bookingId: booking.id, userId: 'user-1', role: 'USER' }),
      ).rejects.toMatchObject({ code: ERROR_CODES.INVALID_BOOKING_STATUS, status: 409 });
    });

    it('rejects an unknown booking', async () => {
      await expect(
        service.cancel({
          bookingId: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
          userId: 'user-1',
          role: 'USER',
        }),
      ).rejects.toMatchObject({ code: ERROR_CODES.NOT_FOUND });
    });
  });

  describe('reschedule', () => {
    it('moves a booking and emits both old and new times', async () => {
      const booking = await create();

      const moved = await service.reschedule({
        bookingId: booking.id,
        startAt: SLOT_1000.startAt,
        endAt: '2026-11-02T05:00:00.000Z',
        userId: 'user-1',
        role: 'USER',
      });

      expect(moved.startAt).toBe(SLOT_1000.startAt);
      expect(moved.status).toBe('CONFIRMED');

      const event = store
        .snapshot()
        .find((row) => row.event.type === EVENT_TYPES.BOOKING_RESCHEDULED);
      const data = event?.event.data as BookingRescheduledV1;
      expect(data.previousStartAt).toBe(SLOT_0900.startAt);
      expect(data.previousEndAt).toBe(SLOT_0900.endAt);
      expect(data.startAt).toBe(SLOT_1000.startAt);
    });

    it('rejects a reschedule by another regular user', async () => {
      const booking = await create();

      await expect(
        service.reschedule({
          bookingId: booking.id,
          startAt: SLOT_1000.startAt,
          endAt: '2026-11-02T05:00:00.000Z',
          userId: 'user-2',
          role: 'USER',
        }),
      ).rejects.toMatchObject({ code: ERROR_CODES.FORBIDDEN });
    });

    it('rejects a reschedule into a booked slot', async () => {
      const first = await create();
      await create({
        startAt: SLOT_0930.startAt,
        endAt: SLOT_1000.endAt,
        userId: 'user-2',
        userEmail: 'other@example.com',
      });

      await expect(
        service.reschedule({
          bookingId: first.id,
          startAt: SLOT_0930.startAt,
          endAt: SLOT_1000.endAt,
          userId: 'user-1',
          role: 'USER',
        }),
      ).rejects.toMatchObject({ code: ERROR_CODES.SLOT_UNAVAILABLE, status: 409 });
    });

    it('rejects a reschedule of a cancelled booking', async () => {
      const booking = await create();
      await service.cancel({ bookingId: booking.id, userId: 'user-1', role: 'USER' });

      await expect(
        service.reschedule({
          bookingId: booking.id,
          startAt: SLOT_1000.startAt,
          endAt: '2026-11-02T05:00:00.000Z',
          userId: 'user-1',
          role: 'USER',
        }),
      ).rejects.toMatchObject({ code: ERROR_CODES.INVALID_BOOKING_STATUS });
    });

    it('rejects a reschedule after the cutoff', async () => {
      const booking = await create();
      clock.set('2026-11-02T03:00:00.000Z');

      await expect(
        service.reschedule({
          bookingId: booking.id,
          startAt: SLOT_1000.startAt,
          endAt: '2026-11-02T05:00:00.000Z',
          userId: 'user-1',
          role: 'USER',
        }),
      ).rejects.toMatchObject({ code: ERROR_CODES.CANCELLATION_CUTOFF_PASSED });
    });

    it('rejects a reschedule into the past', async () => {
      const booking = await create();
      clock.set('2026-11-02T01:00:00.000Z');

      await expect(
        service.reschedule({
          bookingId: booking.id,
          startAt: '2026-11-02T00:00:00.000Z',
          endAt: '2026-11-02T00:30:00.000Z',
          userId: 'user-1',
          role: 'USER',
        }),
      ).rejects.toMatchObject({ code: ERROR_CODES.VALIDATION_FAILED });
    });
  });

  describe('listMine', () => {
    it('returns only the caller bookings, newest start first', async () => {
      await create();
      await create({
        startAt: SLOT_1000.startAt,
        endAt: '2026-11-02T05:00:00.000Z',
        idempotencyKey: 'second',
      });
      await create({
        startAt: SLOT_0930.startAt,
        endAt: SLOT_0930.endAt,
        userId: 'user-2',
        userEmail: 'other@example.com',
      });

      const mine = await service.listMine('user-1');

      expect(mine).toHaveLength(2);
      expect(mine.map((booking) => booking.startAt)).toEqual([
        SLOT_1000.startAt,
        SLOT_0900.startAt,
      ]);
    });

    it('returns an empty list for a user without bookings', async () => {
      await expect(service.listMine('nobody')).resolves.toEqual([]);
    });
  });

  describe('listAll (admin)', () => {
    it('returns every user booking for an admin', async () => {
      await create();
      await create({
        startAt: SLOT_0930.startAt,
        endAt: SLOT_0930.endAt,
        userId: 'user-2',
        userEmail: 'other@example.com',
      });

      const all = await service.listAll('ADMIN');

      expect(all).toHaveLength(2);
      expect(all.map((booking) => booking.userId).sort()).toEqual(['user-1', 'user-2']);
    });

    it('rejects a non-admin caller', async () => {
      await expect(service.listAll('USER')).rejects.toMatchObject({
        code: ERROR_CODES.FORBIDDEN,
        status: 403,
      });
    });
  });

  it('exposes DomainError instances rather than HTTP exceptions', async () => {
    await expect(create({ resourceId: 'missing' })).rejects.toBeInstanceOf(DomainError);
  });
});
