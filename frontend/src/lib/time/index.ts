import { DateTime } from 'luxon';

export interface DayOption {
  /** Calendar date in the resource timezone, YYYY-MM-DD. */
  date: string;
  weekday: string;
  day: string;
  month: string;
  label: string;
  isToday: boolean;
}

/** Today's calendar date in an IANA timezone. Never use `new Date()` for this. */
export function todayInZone(timezone: string, now: DateTime = DateTime.now()): string {
  return now.setZone(timezone).toISODate() ?? now.toISODate() ?? '';
}

export function buildDateOptions(
  timezone: string,
  count = 14,
  fromDate?: string,
  now: DateTime = DateTime.now(),
): DayOption[] {
  const base = fromDate
    ? DateTime.fromISO(fromDate, { zone: timezone })
    : now.setZone(timezone);
  const start = base.isValid ? base.startOf('day') : DateTime.now().setZone(timezone).startOf('day');
  const today = todayInZone(timezone, now);

  return Array.from({ length: count }, (_, index) => {
    const day = start.plus({ days: index });
    const date = day.toISODate() ?? '';
    return {
      date,
      weekday: day.toFormat('ccc'),
      day: day.toFormat('dd'),
      month: day.toFormat('LLL'),
      label: day.toFormat('cccc, dd LLLL'),
      isToday: date === today,
    };
  });
}

export function formatSlotTime(iso: string, timezone: string): string {
  const value = DateTime.fromISO(iso, { zone: 'utc' }).setZone(timezone);
  return value.isValid ? value.toFormat('h:mm a') : '—';
}

export function formatLongDate(date: string, timezone: string): string {
  const value = DateTime.fromISO(date, { zone: timezone });
  return value.isValid ? value.toFormat('cccc, dd LLLL yyyy') : date;
}

export function formatShortDate(date: string, timezone: string): string {
  const value = DateTime.fromISO(date, { zone: timezone });
  return value.isValid ? value.toFormat('dd LLL') : date;
}

/** "09:00 – 09:30" in the resource timezone. */
export function formatTimeRange(startAt: string, endAt: string, timezone: string): string {
  return `${formatSlotTime(startAt, timezone)} – ${formatSlotTime(endAt, timezone)}`;
}

/** "Mon, 02 Nov 2026 · 09:00 – 09:30 (GMT+5:30)" */
export function formatBookingRange(startAt: string, endAt: string, timezone: string): string {
  const start = DateTime.fromISO(startAt, { zone: 'utc' }).setZone(timezone);
  const end = DateTime.fromISO(endAt, { zone: 'utc' }).setZone(timezone);
  if (!start.isValid || !end.isValid) return '—';
  const zone = start.offsetNameShort ?? timezone;
  const sameDay = start.toISODate() === end.toISODate();
  if (sameDay) {
    return `${start.toFormat('ccc, dd LLL yyyy')} · ${start.toFormat('h:mm a')} – ${end.toFormat('h:mm a')} (${zone})`;
  }
  return `${start.toFormat('ccc, dd LLL yyyy, h:mm a')} – ${end.toFormat('ccc, dd LLL yyyy, h:mm a')} (${zone})`;
}

export function isFuture(iso: string, now: Date = new Date()): boolean {
  return DateTime.fromISO(iso).toMillis() > now.getTime();
}

export function relativeDayLabel(iso: string, timezone: string): string {
  const value = DateTime.fromISO(iso, { zone: 'utc' }).setZone(timezone);
  if (!value.isValid) return '';
  const today = DateTime.now().setZone(timezone).startOf('day');
  const day = value.startOf('day');
  const diff = day.diff(today, 'days').days;
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  return value.toFormat('ccc, dd LLL');
}
