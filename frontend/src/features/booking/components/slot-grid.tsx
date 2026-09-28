import { useRef, type KeyboardEvent } from 'react';
import { CalendarX2 } from 'lucide-react';
import type { Slot } from '@/lib/api/types';
import { formatSlotTime } from '@/lib/time';
import { cn } from '@/lib/utils';
import { EmptyState } from '@/components/ui/skeleton';
import { groupSlots, slotAriaLabel } from '../utils';

export function SlotGrid({
  slots,
  timezone,
  date,
  resourceName,
  selectedStart,
  conflictStart,
  disabled = false,
  onSelect,
}: {
  slots: Slot[];
  timezone: string;
  date: string;
  resourceName: string;
  selectedStart: string | null;
  conflictStart?: string | null;
  disabled?: boolean;
  onSelect: (slot: Slot) => void;
}) {
  const refs = useRef(new Map<string, HTMLButtonElement>());
  const groups = groupSlots(slots, timezone);
  const available = slots.filter((slot) => slot.available);
  const selectedIsAvailable = available.some((slot) => slot.startAt === selectedStart);
  const firstAvailable = available[0]?.startAt ?? null;
  const tabbable = selectedIsAvailable ? selectedStart : firstAvailable;

  const move = (event: KeyboardEvent<HTMLButtonElement>, current: Slot) => {
    if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    const index = available.findIndex((slot) => slot.startAt === current.startAt);
    if (index < 0) return;
    const direction = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
    const next = available[(index + direction + available.length) % available.length];
    if (!next) return;
    refs.current.get(next.startAt)?.focus();
    onSelect(next);
  };

  if (slots.length === 0) {
    return (
      <EmptyState
        icon={<CalendarX2 className="h-8 w-8" />}
        title="No availability on this day"
        description="Try another date — most resources open new slots two weeks ahead."
      />
    );
  }

  return (
    <div role="radiogroup" aria-label={`Available times for ${resourceName}`} className="space-y-6">
      {groups.map((group) => (
        <section key={group.id} aria-labelledby={`${group.id}-label`}>
          <div className="mb-2 flex items-center justify-between">
            <h3 id={`${group.id}-label`} className="eyebrow">
              {group.label}
            </h3>
            <span className="text-xs text-muted">{group.slots.length} slots</span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {group.slots.map((slot) => {
              const selected = slot.startAt === selectedStart;
              const conflict = slot.startAt === conflictStart;
              return (
                <button
                  key={slot.startAt}
                  ref={(element) => {
                    if (element) refs.current.set(slot.startAt, element);
                    else refs.current.delete(slot.startAt);
                  }}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={slotAriaLabel(slot, timezone, date, resourceName)}
                  disabled={!slot.available || disabled}
                  tabIndex={slot.startAt === tabbable ? 0 : -1}
                  onClick={() => onSelect(slot)}
                  onKeyDown={(event) => move(event, slot)}
                  className={cn(
                    'slot group relative flex flex-col items-start rounded-xl border px-3.5 py-3 text-left transition duration-200',
                    slot.available
                      ? 'border-line bg-surface hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-soft'
                      : 'cursor-not-allowed border-line/60 bg-surface-2/60 text-muted opacity-60',
                    selected && 'border-accent bg-accent text-accent-ink shadow-soft hover:border-accent',
                    conflict && 'animate-shake border-danger/60',
                  )}
                >
                  <span className="text-sm font-semibold">
                    {formatSlotTime(slot.startAt, timezone)}
                  </span>
                  <span className={cn('text-[11px]', selected ? 'text-accent-ink/75' : 'text-muted')}>
                    {slot.available ? 'Available' : 'Booked'}
                  </span>
                  {selected ? (
                    <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-accent-ink" />
                  ) : null}
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
