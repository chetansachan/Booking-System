import { describe, expect, it } from 'vitest';
import { DateTime } from 'luxon';
import {
  buildDateOptions,
  formatBookingRange,
  formatLongDate,
  formatSlotTime,
  todayInZone,
} from './index';

describe('time helpers', () => {
  const now = DateTime.fromISO('2026-11-02T00:00:00.000Z');

  it('resolves today in the resource timezone', () => {
    expect(todayInZone('Asia/Kolkata', now)).toBe('2026-11-02');
    expect(todayInZone('America/Los_Angeles', now)).toBe('2026-11-01');
  });

  it('builds consecutive date options', () => {
    const options = buildDateOptions('Asia/Kolkata', 3, undefined, now);

    expect(options.map((option) => option.date)).toEqual([
      '2026-11-02',
      '2026-11-03',
      '2026-11-04',
    ]);
    expect(options[0]?.isToday).toBe(true);
    expect(options[0]?.weekday).toBe('Mon');
  });

  it('formats slot times in the resource timezone', () => {
    expect(formatSlotTime('2026-11-02T03:30:00.000Z', 'Asia/Kolkata')).toBe('9:00 AM');
    expect(formatSlotTime('2026-11-02T03:30:00.000Z', 'UTC')).toBe('3:30 AM');
  });

  it('handles the repeated DST hour', () => {
    expect(formatSlotTime('2026-11-01T05:00:00.000Z', 'America/New_York')).toBe('1:00 AM');
    expect(formatSlotTime('2026-11-01T06:00:00.000Z', 'America/New_York')).toBe('1:00 AM');
  });

  it('formats a same-day booking range with the offset', () => {
    const text = formatBookingRange(
      '2026-11-02T03:30:00.000Z',
      '2026-11-02T04:00:00.000Z',
      'Asia/Kolkata',
    );

    expect(text).toContain('Mon, 02 Nov 2026');
    expect(text).toContain('9:00 AM – 9:30 AM');
    // ICU reports the same offset differently per platform: "IST" on Windows,
    // "GMT+5:30" on the Linux CI runners.
    expect(text).toMatch(/IST|GMT\+5:30|UTC\+5:30/);
  });

  it('formats long dates without shifting the calendar day', () => {
    expect(formatLongDate('2026-11-02', 'Asia/Kolkata')).toBe('Monday, 02 November 2026');
  });
});
