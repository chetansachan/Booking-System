import { useEffect, useState } from 'react';
import { CalendarCheck } from 'lucide-react';

/** Free-tier instances sleep when idle, so a slow first paint is expected. */
const SLOW_BOOT_HINT_MS = 3500;

export function BootSplash() {
  const [slowBoot, setSlowBoot] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setSlowBoot(true), SLOW_BOOT_HINT_MS);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <div className="grid min-h-screen place-items-center bg-bg">
      <div className="flex flex-col items-center gap-5">
        <div className="flex animate-pulse items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-accent-ink shadow-soft">
            <CalendarCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="font-display text-lg font-semibold tracking-tight">Booking Platform</span>
        </div>
        <div className="h-1 w-40 overflow-hidden rounded-full bg-surface-2">
          <div className="h-full w-1/2 animate-[shimmer_1.2s_linear_infinite] rounded-full bg-accent" />
        </div>
        <p className="text-xs uppercase tracking-[0.2em] text-muted">Restoring your session</p>
        {slowBoot ? (
          <p className="max-w-xs text-center text-xs text-muted">
            Waking the server — the free tier sleeps when idle, so the first request can take a
            minute.
          </p>
        ) : null}
      </div>
    </div>
  );
}
