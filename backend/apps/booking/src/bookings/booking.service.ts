import { Inject, Injectable } from '@nestjs/common';
import { DateTime } from 'luxon';
import {
  DomainError,
  ERROR_CODES,
  EVENT_TYPES,
  type BookingCancelledV1,
  type BookingCreatedV1,
  type BookingDto,
  type BookingRescheduledV1,
  type CancelBookingRequest,
  type CreateBookingRequest,
  type EventEnvelope,
  type RescheduleBookingRequest,
  type UserRole,
} from '@app/contracts';
import { CLOCK, newId, resolveCorrelationId, type Clock } from '@app/common';
import {
  BOOKING_STORE,
  BookingConflictError,
  type BookingStore,
} from './booking.store';
import type { Booking } from './booking.entity';
import { toBookingDto } from './booking.entity';
import { AvailabilityService } from '../availability/availability.service';
import { BOOKING_POLICY, type BookingPolicy } from './booking.policy';
import { RESOURCE_REPOSITORY, type Resource, type ResourceRepository } from '../resources/resource';

const ZONED_ISO_PATTERN = /(?:Z|[+-]\d{2}:\d{2})$/;

@Injectable()
export class BookingService {
  constructor(
    @Inject(BOOKING_STORE) private readonly store: BookingStore,
    @Inject(RESOURCE_REPOSITORY) private readonly resources: ResourceRepository,
    @Inject(BOOKING_POLICY) private readonly policy: BookingPolicy,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly availability: AvailabilityService,
  ) {}

  async create(input: CreateBookingRequest): Promise<BookingDto> {
    const now = this.clock.now();
    const correlationId = resolveCorrelationId(input.correlationId);
    const idempotencyKey = this.normalizeIdempotencyKey(input.idempotencyKey);

    if (idempotencyKey) {
      const existing = await this.store.findByIdempotencyKey(input.userId, idempotencyKey);
      if (existing) return toBookingDto(existing);
    }

    const resource = await this.getResource(input.resourceId);
    const start = parseInstant(input.startAt, 'startAt');
    const end = parseInstant(input.endAt, 'endAt');
    this.validateRange(resource, start, end, now);
    await this.assertCoverage(resource, start, end, now);

    const booking: Booking = {
      id: newId(),
      userId: input.userId,
      userEmail: input.userEmail,
      resourceId: resource.id,
      resourceName: resource.name,
      startAt: start.toJSDate(),
      endAt: end.toJSDate(),
      status: 'CONFIRMED',
      idempotencyKey,
      createdAt: now,
      cancelledAt: null,
      cancelReason: null,
    };

    const event: EventEnvelope<BookingCreatedV1> = {
      id: newId(),
      type: EVENT_TYPES.BOOKING_CREATED,
      version: 1,
      occurredAt: now.toISOString(),
      correlationId,
      data: {
        bookingId: booking.id,
        userId: booking.userId,
        userEmail: booking.userEmail,
        resourceId: booking.resourceId,
        resourceName: booking.resourceName,
        timezone: resource.timezone,
        startAt: booking.startAt.toISOString(),
        endAt: booking.endAt.toISOString(),
      },
    };

    try {
      const saved = await this.store.insertWithOutbox(booking, event);
      return toBookingDto(saved);
    } catch (error) {
      if (error instanceof BookingConflictError) {
        throw new DomainError(
          ERROR_CODES.BOOKING_CONFLICT,
          'That time was just booked by someone else. Please choose another slot.',
          409,
        );
      }
      throw error;
    }
  }

  async listMine(userId: string): Promise<BookingDto[]> {
    const bookings = await this.store.listByUser(userId);
    return bookings.map(toBookingDto);
  }

  async listAll(role: UserRole): Promise<BookingDto[]> {
    if (role !== 'ADMIN') {
      throw DomainError.forbidden('Only administrators can list every booking');
    }
    const bookings = await this.store.listAll();
    return bookings.map(toBookingDto);
  }

  async cancel(input: CancelBookingRequest): Promise<BookingDto> {
    const now = this.clock.now();
    const booking = await this.getBooking(input.bookingId);
    this.assertCanManage(booking, input.userId, input.role);

    if (booking.status !== 'CONFIRMED') {
      throw new DomainError(
        ERROR_CODES.INVALID_BOOKING_STATUS,
        `Only confirmed bookings can be cancelled (current status: ${booking.status})`,
        409,
      );
    }
    this.assertBeforeCutoff(booking, now, 'cancelled');

    const reason = input.reason?.trim() || null;
    if (reason && reason.length > 500) {
      throw DomainError.validation('reason must be at most 500 characters');
    }

    const updated: Booking = {
      ...booking,
      status: 'CANCELLED',
      cancelledAt: now,
      cancelReason: reason,
    };
    const event: EventEnvelope<BookingCancelledV1> = {
      id: newId(),
      type: EVENT_TYPES.BOOKING_CANCELLED,
      version: 1,
      occurredAt: now.toISOString(),
      correlationId: resolveCorrelationId(input.correlationId),
      data: {
        bookingId: updated.id,
        userId: updated.userId,
        userEmail: updated.userEmail,
        resourceId: updated.resourceId,
        resourceName: updated.resourceName,
        timezone: await this.resourceTimezone(updated.resourceId),
        startAt: updated.startAt.toISOString(),
        endAt: updated.endAt.toISOString(),
        reason,
        cancelledAt: now.toISOString(),
      },
    };

    await this.store.updateWithOutbox(updated, event);
    return toBookingDto(updated);
  }

  async reschedule(input: RescheduleBookingRequest): Promise<BookingDto> {
    const now = this.clock.now();
    const booking = await this.getBooking(input.bookingId);
    this.assertCanManage(booking, input.userId, input.role);

    if (booking.status !== 'CONFIRMED') {
      throw new DomainError(
        ERROR_CODES.INVALID_BOOKING_STATUS,
        `Only confirmed bookings can be rescheduled (current status: ${booking.status})`,
        409,
      );
    }
    this.assertBeforeCutoff(booking, now, 'rescheduled');

    const resource = await this.getResource(booking.resourceId);
    const start = parseInstant(input.startAt, 'startAt');
    const end = parseInstant(input.endAt, 'endAt');
    this.validateRange(resource, start, end, now);
    await this.assertCoverage(resource, start, end, now, booking.id);

    const updated: Booking = {
      ...booking,
      startAt: start.toJSDate(),
      endAt: end.toJSDate(),
    };
    const event: EventEnvelope<BookingRescheduledV1> = {
      id: newId(),
      type: EVENT_TYPES.BOOKING_RESCHEDULED,
      version: 1,
      occurredAt: now.toISOString(),
      correlationId: resolveCorrelationId(input.correlationId),
      data: {
        bookingId: updated.id,
        userId: updated.userId,
        userEmail: updated.userEmail,
        resourceId: updated.resourceId,
        resourceName: updated.resourceName,
        timezone: resource.timezone,
        previousStartAt: booking.startAt.toISOString(),
        previousEndAt: booking.endAt.toISOString(),
        startAt: updated.startAt.toISOString(),
        endAt: updated.endAt.toISOString(),
      },
    };

    try {
      await this.store.updateWithOutbox(updated, event);
    } catch (error) {
      if (error instanceof BookingConflictError) {
        throw new DomainError(
          ERROR_CODES.BOOKING_CONFLICT,
          'The new time overlaps another booking. Please choose another slot.',
          409,
        );
      }
      throw error;
    }
    return toBookingDto(updated);
  }

  private async getResource(resourceId: string): Promise<Resource> {
    const resource = await this.resources.findById(resourceId);
    if (!resource) throw DomainError.notFound(`Resource "${resourceId}" was not found`);
    if (!resource.active) {
      throw new DomainError(ERROR_CODES.RESOURCE_INACTIVE, 'This resource is not accepting bookings', 409);
    }
    return resource;
  }

  private async getBooking(bookingId: string): Promise<Booking> {
    const booking = await this.store.findById(bookingId);
    if (!booking) throw DomainError.notFound(`Booking "${bookingId}" was not found`);
    return booking;
  }

  private normalizeIdempotencyKey(value: string | undefined): string | null {
    if (value === undefined) return null;
    const key = value.trim();
    if (key.length === 0) return null;
    if (key.length > 200) throw DomainError.validation('Idempotency-Key must be at most 200 characters');
    return key;
  }

  private validateRange(resource: Resource, start: DateTime, end: DateTime, now: Date): void {
    const durationMs = end.toMillis() - start.toMillis();
    if (durationMs <= 0) throw DomainError.validation('endAt must be after startAt');

    const durationMinutes = durationMs / 60_000;
    if (!Number.isInteger(durationMinutes)) {
      throw DomainError.validation('Bookings must use whole minutes');
    }
    if (durationMinutes < resource.slotMinutes) {
      throw DomainError.validation(`Bookings must be at least ${resource.slotMinutes} minutes long`);
    }
    if (durationMinutes % resource.slotMinutes !== 0) {
      throw DomainError.validation(`Bookings must align to ${resource.slotMinutes}-minute slots`);
    }
    const maxMinutes = Math.min(this.policy.maxBookingMinutes, resource.maxBookingMinutes);
    if (durationMinutes > maxMinutes) {
      throw DomainError.validation(`Bookings may not exceed ${maxMinutes} minutes`);
    }
    if (start.toMillis() <= now.getTime()) {
      throw DomainError.validation('startAt must be in the future');
    }

    const startLocal = start.setZone(resource.timezone);
    const endLocal = end.setZone(resource.timezone);
    if (!startLocal.isValid || !endLocal.isValid) {
      throw DomainError.validation(`Invalid timezone "${resource.timezone}"`);
    }
    if (startLocal.toISODate() !== endLocal.toISODate()) {
      throw DomainError.validation('A booking must start and end on the same local day');
    }
  }

  private async assertCoverage(
    resource: Resource,
    start: DateTime,
    end: DateTime,
    now: Date,
    excludeBookingId?: string,
  ): Promise<void> {
    const localDate = start.setZone(resource.timezone).toISODate();
    if (!localDate) throw DomainError.validation('Invalid startAt');

    const overlapping = await this.store.listConfirmedBetween(
      resource.id,
      start.toJSDate(),
      end.toJSDate(),
    );
    const bookings = excludeBookingId
      ? overlapping.filter((candidate) => candidate.id !== excludeBookingId)
      : overlapping;

    const slots = this.availability.getSlots(resource, localDate, bookings, now);
    const startIso = start.toUTC().toISO();
    const endIso = end.toUTC().toISO();
    if (!startIso || !endIso) throw DomainError.validation('Invalid booking range');

    const index = slots.findIndex((slot) => slot.startAt === startIso);
    if (index < 0) {
      throw DomainError.validation('startAt must align with an available slot boundary');
    }

    let cursor = startIso;
    for (let i = index; i < slots.length; i += 1) {
      const slot = slots[i];
      if (!slot || slot.startAt >= endIso) break;
      if (slot.startAt !== cursor || !slot.available) {
        throw new DomainError(
          ERROR_CODES.SLOT_UNAVAILABLE,
          'The selected time range is not fully available',
          409,
        );
      }
      cursor = slot.endAt;
    }
    if (cursor !== endIso) {
      throw DomainError.validation('endAt must align with an available slot boundary');
    }
  }

  private assertCanManage(booking: Booking, userId: string, role: UserRole): void {
    if (booking.userId !== userId && role !== 'ADMIN') {
      throw DomainError.forbidden('You do not have permission to change this booking');
    }
  }

  private assertBeforeCutoff(booking: Booking, now: Date, action: string): void {
    const cutoff = DateTime.fromJSDate(booking.startAt).minus({
      minutes: this.policy.cancellationCutoffMinutes,
    });
    if (now.getTime() > cutoff.toMillis()) {
      throw new DomainError(
        ERROR_CODES.CANCELLATION_CUTOFF_PASSED,
        `Bookings can only be ${action} at least ${this.policy.cancellationCutoffMinutes} minutes before they start`,
        422,
        { cutoffMinutes: this.policy.cancellationCutoffMinutes },
      );
    }
  }

  private async resourceTimezone(resourceId: string): Promise<string> {
    const resource = await this.resources.findById(resourceId);
    return resource?.timezone ?? 'UTC';
  }
}

function parseInstant(value: string, field: string): DateTime {
  const parsed = DateTime.fromISO(value, { setZone: true });
  if (!ZONED_ISO_PATTERN.test(value) || !parsed.isValid) {
    throw DomainError.validation(`${field} must be an ISO-8601 instant with a UTC offset (e.g. ...Z)`);
  }
  return parsed.toUTC();
}
