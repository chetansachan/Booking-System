import { Clock3, Globe2, ShieldCheck } from 'lucide-react';
import type { Resource, Slot } from '@/lib/api/types';
import { formatLongDate, formatTimeRange } from '@/lib/time';
import { durationMinutes } from '../utils';
import { ConfirmButton, type ConfirmState } from './confirm-button';

export function BookingSummary({
  resource,
  slot,
  date,
  isAuthenticated,
  state,
  error,
  onConfirm,
  onSignIn,
  onSignUp,
}: {
  resource: Resource;
  slot: Slot;
  date: string;
  isAuthenticated: boolean;
  state: ConfirmState;
  error: string | null;
  onConfirm: () => void;
  onSignIn: () => void;
  onSignUp?: () => void;
}) {
  return (
    <aside className="card-surface space-y-5 p-5 lg:sticky lg:top-24" aria-label="Booking summary">
      <div>
        <p className="eyebrow">Your selection</p>
        <h2 className="mt-1 text-xl font-semibold">{resource.name}</h2>
        <p className="mt-1 text-sm text-muted">{formatLongDate(date, resource.timezone)}</p>
      </div>

      <dl className="space-y-3 border-y border-line py-4 text-sm">
        <div className="flex items-center justify-between gap-4">
          <dt className="inline-flex items-center gap-2 text-muted">
            <Clock3 className="h-4 w-4" /> Time
          </dt>
          <dd className="font-medium">
            {formatTimeRange(slot.startAt, slot.endAt, resource.timezone)}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="inline-flex items-center gap-2 text-muted">
            <Globe2 className="h-4 w-4" /> Timezone
          </dt>
          <dd className="font-medium">{resource.timezone}</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-muted">Duration</dt>
          <dd className="font-medium">{durationMinutes(slot.startAt, slot.endAt)} min</dd>
        </div>
      </dl>

      <div className="rounded-xl bg-accent-soft px-3.5 py-3 text-xs leading-relaxed text-accent">
        Times are shown in the resource's timezone, where the appointment happens.
      </div>

      {error ? (
        <p role="alert" className="rounded-xl border border-danger/25 bg-danger/10 px-3.5 py-3 text-sm text-danger">
          {error}
        </p>
      ) : null}

      {isAuthenticated ? (
        <ConfirmButton
          state={state}
          onClick={onConfirm}
          disabled={state === 'pending' || state === 'success'}
        />
      ) : (
        <div className="space-y-2.5">
          <ConfirmButton state="idle" onClick={onSignIn} label="Sign in to confirm" />
          {onSignUp ? (
            <p className="text-center text-xs text-muted">
              New here?{' '}
              <button
                type="button"
                onClick={onSignUp}
                className="font-medium text-accent hover:underline"
              >
                Create an account
              </button>
            </p>
          ) : null}
        </div>
      )}

      <p className="flex items-start gap-2 text-[11px] leading-relaxed text-muted">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        The slot is held by a database constraint, so two people can never confirm the same time.
      </p>
    </aside>
  );
}
