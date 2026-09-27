import { describe, expect, it } from 'vitest';
import type { Slot } from '@/lib/api/types';
import { SLOT_0900, SLOT_1000, SLOT_1400 } from '@/test/fixtures';
import { availableSlots, durationMinutes, firstAvailableStart, groupSlots, slotAriaLabel } from './utils';

const slots: Slot[] = [
  SLOT_0900,
  { ...SLOT_0900, startAt: '2026-11-02T04:00:00.000Z', endAt: '2026-11-02T04:30:00.000Z', available: false },
  SLOT_1000,
  SLOT_1400,
];

describe('booking slot utils', () => {
  it('groups slots into morning, afternoon and evening', () => {
    const groups = groupSlots(slots, 'Asia/Kolkata');
    expect(groups.map((group) => group.label)).toEqual(['Morning', 'Afternoon']);
    expect(groups[0]?.slots).toHaveLength(3);
    expect(groups[1]?.slots).toHaveLength(1);
  });

  it('filters available slots and picks the first start', () => {
    expect(availableSlots(slots)).toHaveLength(3);
    expect(firstAvailableStart(slots)).toBe(SLOT_0900.startAt);
    expect(firstAvailableStart([{ ...SLOT_0900, available: false }])).toBeNull();
  });

  it('computes the duration in minutes', () => {
    expect(durationMinutes(SLOT_0900.startAt, SLOT_0900.endAt)).toBe(30);
  });

  it('builds a descriptive accessible label', () => {
    expect(slotAriaLabel(SLOT_0900, 'Asia/Kolkata', '2026-11-02', 'Dr. Meera Nair')).toBe(
      'Dr. Meera Nair, Monday, 02 November 2026, 9:00 AM to 9:30 AM, available',
    );
  });
});
