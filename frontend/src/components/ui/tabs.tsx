import { cn } from '@/lib/utils';

export interface TabItem<T extends string> {
  value: T;
  label: string;
  count?: number;
}

export function Tabs<T extends string>({
  value,
  onChange,
  items,
  label,
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  items: TabItem<T>[];
  label: string;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn('inline-flex rounded-full border border-line bg-surface p-1', className)}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        event.preventDefault();
        const index = items.findIndex((item) => item.value === value);
        const direction = event.key === 'ArrowRight' ? 1 : -1;
        const next = items[(index + direction + items.length) % items.length];
        if (next) onChange(next.value);
      }}
    >
      {items.map((item) => (
        <button
          key={item.value}
          role="tab"
          type="button"
          aria-selected={value === item.value}
          tabIndex={value === item.value ? 0 : -1}
          onClick={() => onChange(item.value)}
          className={cn(
            'rounded-full px-4 py-2 text-sm font-medium transition',
            value === item.value
              ? 'bg-accent text-accent-ink shadow-soft'
              : 'text-muted hover:text-ink',
          )}
        >
          {item.label}
          {typeof item.count === 'number' ? (
            <span className="ml-1.5 text-xs opacity-70">{item.count}</span>
          ) : null}
        </button>
      ))}
    </div>
  );
}
