import { Injectable, Inject } from '@nestjs/common';
import { DateTime } from 'luxon';
import { DomainError, type SlotDto } from '@app/contracts';
import { CLOCK, type Clock } from '@app/common';
import type { Booking } from '../bookings/booking.entity';
import type { Resource } from '../resources/resource';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX_SLOTS_PER_DAY = 1000;

/**
 * Pure slot calculation for one resource/day.
 *
 * Rules are local wall-clock windows in the resource timezone. Slots are
 * generated on the absolute timeline (so a spring-forward day correctly loses
 * an hour, and a fall-back day gains one) and returned in UTC.
 */
@Injectable()
export class AvailabilityService {
  constructor(@Inject(CLOCK) private readonly clock: Clock) {}

  getSlots(
    resource: Resource,
    date: string,
    bookings: Booking[],
    now: Date = this.clock.now(),
  ): SlotDto[] {
    if (!DATE_PATTERN.test(date)) {
      throw DomainError.validation('date must use the YYYY-MM-DD format');
    }

    const day = DateTime.fromISO(date, { zone: resource.timezone });
    if (!day.isValid || day.toISODate() !== date) {
      throw DomainError.validation(`Invalid date "${date}" for timezone "${resource.timezone}"`);
    }

    const slots = new Map<string, SlotDto>();
    const rules = resource.availabilityRules.filter((rule) => rule.dayOfWeek === day.weekday);

    for (const rule of rules) {
      if (!TIME_PATTERN.test(rule.start) || !TIME_PATTERN.test(rule.end)) {
        throw DomainError.validation(
          `Resource "${resource.id}" has an invalid availability rule (${rule.start}-${rule.end})`,
        );
      }

      const windowStart = DateTime.fromISO(`${date}T${rule.start}:00`, {
        zone: resource.timezone,
      });
      let windowEnd = DateTime.fromISO(`${date}T${rule.end}:00`, { zone: resource.timezone });
      if (!windowStart.isValid || !windowEnd.isValid) {
        throw DomainError.validation(`Resource "${resource.id}" has an invalid timezone`);
      }
      // Overnight window, e.g. 22:00-00:30.
      if (windowEnd.toMillis() <= windowStart.toMillis()) {
        windowEnd = windowEnd.plus({ days: 1 });
      }

      let cursor = windowStart;
      let produced = 0;
      while (cursor.plus({ minutes: resource.slotMinutes }).toMillis() <= windowEnd.toMillis()) {
        if (++produced > MAX_SLOTS_PER_DAY) {
          throw DomainError.validation(`Resource "${resource.id}" produces too many slots`);
        }
        const slotStart = cursor;
        const slotEnd = cursor.plus({ minutes: resource.slotMinutes });
        cursor = slotEnd;

        // An overnight rule may cross midnight: only slots starting on the
        // requested local date belong to this day.
        if (slotStart.toISODate() !== date) continue;

        const startAt = slotStart.toUTC().toISO();
        const endAt = slotEnd.toUTC().toISO();
        if (!startAt || !endAt) continue;
        if (!slots.has(startAt)) slots.set(startAt, { startAt, endAt, available: true });
      }
    }

    const confirmed = bookings.filter((booking) => booking.status === 'CONFIRMED');
    const nowMs = now.getTime();

    return [...slots.values()]
      .map((slot) => {
        const startMs = Date.parse(slot.startAt);
        const endMs = Date.parse(slot.endAt);
        const booked = confirmed.some(
          (booking) =>
            booking.startAt.getTime() < endMs && booking.endAt.getTime() > startMs,
        );
        return { ...slot, available: startMs > nowMs && !booked };
      })
      .sort((a, b) => a.startAt.localeCompare(b.startAt));
  }
}
