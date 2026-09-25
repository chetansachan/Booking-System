import type { BookingStatus } from '@/lib/api/types';
import { cn } from '@/lib/utils';

type Tone = 'success' | 'danger' | 'muted' | 'warn' | 'accent';

const tones: Record<Tone, string> = {
  success: 'bg-success/10 text-success border-success/25',
  danger: 'bg-danger/10 text-danger border-danger/25',
  muted: 'bg-surface-2 text-muted border-line',
  warn: 'bg-warn/10 text-warn border-warn/25',
  accent: 'bg-accent-soft text-accent border-accent/25',
};

export function Badge({
  children,
  tone = 'muted',
  className,
}: {
  children: React.ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: BookingStatus }) {
  if (status === 'CONFIRMED') return <Badge tone="success">Confirmed</Badge>;
  if (status === 'CANCELLED') return <Badge tone="muted">Cancelled</Badge>;
  return <Badge tone="accent">Completed</Badge>;
}
