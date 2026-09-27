import { DateTime } from 'luxon';
import type { Slot } from '@/lib/api/types';
import { formatLongDate, formatSlotTime } from '@/lib/time';

export interface SlotGroup {
  id: string;
  label: string;
  slots: Slot[];
}

export function groupSlots(slots: Slot[], timezone: string): SlotGroup[] {
  const groups: SlotGroup[] = [
    { id: 'morning', label: 'Morning', slots: [] },
    { id: 'afternoon', label: 'Afternoon', slots: [] },
    { id: 'evening', label: 'Evening', slots: [] },
  ];

  for (const slot of slots) {
    const hour = DateTime.fromISO(slot.startAt, { zone: 'utc' }).setZone(timezone).hour;
    const group = hour < 12 ? groups[0] : hour < 17 ? groups[1] : groups[2];
    group?.slots.push(slot);
  }

  return groups.filter((group) => group.slots.length > 0);
}

export function slotAriaLabel(
  slot: Slot,
  timezone: string,
  date: string,
  resourceName: string,
): string {
  const start = formatSlotTime(slot.startAt, timezone);
  const end = formatSlotTime(slot.endAt, timezone);
  const availability = slot.available ? 'available' : 'unavailable';
  return `${resourceName}, ${formatLongDate(date, timezone)}, ${start} to ${end}, ${availability}`;
}

export function durationMinutes(startAt: string, endAt: string): number {
  return Math.round(
    (DateTime.fromISO(endAt).toMillis() - DateTime.fromISO(startAt).toMillis()) / 60_000,
  );
}

export function availableSlots(slots: Slot[]): Slot[] {
  return slots.filter((slot) => slot.available);
}

export function firstAvailableStart(slots: Slot[]): string | null {
  return slots.find((slot) => slot.available)?.startAt ?? null;
}
