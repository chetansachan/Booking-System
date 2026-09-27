import { buildDateOptions } from '@/lib/time';
import { cn } from '@/lib/utils';

export function DateStrip({
  timezone,
  selectedDate,
  onSelect,
  days = 14,
}: {
  timezone: string;
  selectedDate: string;
  onSelect: (date: string) => void;
  days?: number;
}) {
  const options = buildDateOptions(timezone, days);

  return (
    <div className="relative">
      <div
        className="flex gap-2 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="group"
        aria-label="Choose a date"
      >
        {options.map((option) => {
          const selected = option.date === selectedDate;
          return (
            <button
              key={option.date}
              type="button"
              onClick={() => onSelect(option.date)}
              aria-pressed={selected}
              aria-label={option.label}
              className={cn(
                'date-pill flex min-w-[4.6rem] shrink-0 flex-col items-center gap-0.5 rounded-2xl border px-3 py-2.5 transition',
                selected
                  ? 'border-accent bg-accent text-accent-ink shadow-soft'
                  : 'border-line bg-surface text-muted hover:border-accent/40 hover:text-ink',
              )}
            >
              <span className="text-[11px] font-semibold uppercase tracking-wide">
                {option.isToday ? 'Today' : option.weekday}
              </span>
              <span className={cn('text-xl font-semibold leading-none', selected ? '' : 'text-ink')}>
                {option.day}
              </span>
              <span className="text-[11px] uppercase tracking-wide">{option.month}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
