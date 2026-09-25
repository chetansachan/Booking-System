import { Link } from 'react-router-dom';
import { CalendarCheck } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Logo({ className }: { className?: string }) {
  return (
    <Link to="/" className={cn('inline-flex items-center gap-2.5', className)} aria-label="Booking Platform home">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-accent-ink shadow-soft">
        <CalendarCheck className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="font-display text-lg font-semibold tracking-tight">Booking Platform</span>
    </Link>
  );
}
