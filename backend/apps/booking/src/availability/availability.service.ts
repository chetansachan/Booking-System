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
 * Resolves a local wall-clock time inside `zone`. On a fall-back day the same
 * wall clock happens twice, so the caller picks the earliest instant (window
 * start) or the latest one (window end) to cover the whole repeated hour.
 */
function resolveLocal(
  date: string,
  time: string,
  zone: string,
  pick: 'earliest' | 'latest',
): DateTime {
  const naive = DateTime.fromISO(`${date}T${time}:00`, { zone: 'utc' });
  const naiveMs = naive.toMillis();
  const wallClock = naive.toFormat('yyyy-MM-dd HH:mm');
  const offsets = new Set<number>();
  for (const hours of [-36, -12, 0, 12, 36]) {
    offsets.add(naive.plus({ hours }).setZone(zone).offset);
  }
  const matches = [...offsets]
    .map((offset) => DateTime.fromMillis(naiveMs - offset * 60_000, { zone }))
    .filter((candidate) => candidate.toFormat('yyyy-MM-dd HH:mm') === wallClock)
    .sort((a, b) => a.toMillis() - b.toMillis());

  const earliest = matches[0];
  const latest = matches[matches.length - 1];
  if (!earliest || !latest) return DateTime.fromISO(`${date}T${time}:00`, { zone });
  return pick === 'earliest' ? earliest : latest;
}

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

      const windowStart = resolveLocal(date, rule.start, resource.timezone, 'earliest');
      let windowEnd = resolveLocal(date, rule.end, resource.timezone, 'latest');
      if (!windowStart.isValid || !windowEnd.isValid) {
        throw DomainError.validation(`Resource "${resource.id}" has an invalid timezone`);
      }
      // Overnight window, e.g. 22:00-00:30.
      if (windowEnd.toMillis() <= windowStart.toMillis()) {
        windowEnd = windowEnd.plus({ days: 1 });
      }

      // Step along the absolute timeline: `plus({ minutes })` adds wall-clock
      // time, which collapses the repeated hour on a fall-back day and skips
      // across a spring-forward gap.
      const slotMs = resource.slotMinutes * 60_000;
      const windowEndMs = windowEnd.toMillis();
      let cursorMs = windowStart.toMillis();
      let produced = 0;
      while (cursorMs + slotMs <= windowEndMs) {
        if (++produced > MAX_SLOTS_PER_DAY) {
          throw DomainError.validation(`Resource "${resource.id}" produces too many slots`);
        }
        const slotStart = DateTime.fromMillis(cursorMs, { zone: resource.timezone });
        const slotEnd = DateTime.fromMillis(cursorMs + slotMs, { zone: resource.timezone });
        cursorMs += slotMs;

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
