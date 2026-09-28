import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { Slot } from '@/lib/api/types';
import { SLOT_0900, SLOT_1000 } from '@/test/fixtures';
import { SlotGrid } from './slot-grid';

const slots: Slot[] = [
  SLOT_0900,
  { ...SLOT_0900, startAt: '2026-11-02T04:00:00.000Z', endAt: '2026-11-02T04:30:00.000Z', available: false },
  SLOT_1000,
];

describe('SlotGrid', () => {
  it('renders an accessible radio group with labelled slots', () => {
    render(
      <SlotGrid
        slots={slots}
        timezone="Asia/Kolkata"
        date="2026-11-02"
        resourceName="Dr. Meera Nair"
        selectedStart={SLOT_0900.startAt}
        onSelect={vi.fn()}
      />,
    );

    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(3);
    expect(radios[0]).toHaveAttribute('aria-checked', 'true');
    expect(radios[0]).toHaveAccessibleName(
      'Dr. Meera Nair, Monday, 02 November 2026, 9:00 AM to 9:30 AM, available',
    );
    expect(radios[1]).toBeDisabled();
  });

  it('moves focus to the next available slot with the arrow keys', () => {
    const onSelect = vi.fn();
    render(
      <SlotGrid
        slots={slots}
        timezone="Asia/Kolkata"
        date="2026-11-02"
        resourceName="Dr. Meera Nair"
        selectedStart={SLOT_0900.startAt}
        onSelect={onSelect}
      />,
    );

    const radios = screen.getAllByRole('radio');
    radios[0]?.focus();
    fireEvent.keyDown(radios[0]!, { key: 'ArrowRight' });

    expect(onSelect).toHaveBeenCalledWith(SLOT_1000);
    expect(document.activeElement).toBe(radios[2]);
  });

  it('selects a slot with click', () => {
    const onSelect = vi.fn();
    render(
      <SlotGrid
        slots={slots}
        timezone="Asia/Kolkata"
        date="2026-11-02"
        resourceName="Dr. Meera Nair"
        selectedStart={null}
        onSelect={onSelect}
      />,
    );

    screen.getAllByRole('radio')[2]?.click();
    expect(onSelect).toHaveBeenCalledWith(SLOT_1000);
  });

  it('shows an empty state when no slots exist', () => {
    render(
      <SlotGrid
        slots={[]}
        timezone="Asia/Kolkata"
        date="2026-11-02"
        resourceName="Dr. Meera Nair"
        selectedStart={null}
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByText('No availability on this day')).toBeInTheDocument();
  });
});
