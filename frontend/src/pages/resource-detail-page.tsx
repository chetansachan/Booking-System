import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CalendarX2, Clock3, Globe2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/skeleton';
import { ResourceVisual } from '@/features/resources/components/resource-card';
import { useAvailability, useResources } from '@/features/resources/hooks';
import { useAuthStore } from '@/features/auth/store';
import { createBooking } from '@/lib/api/bookings';
import { isAppError, toAppError } from '@/lib/api/errors';
import type { Booking, Slot } from '@/lib/api/types';
import { formatLongDate, formatTimeRange, todayInZone } from '@/lib/time';
import { useShake } from '@/lib/motion/hooks';
import { BookingSummary } from '@/features/booking/components/booking-summary';
import { DateStrip } from '@/features/booking/components/date-strip';
import { SlotGrid } from '@/features/booking/components/slot-grid';
import type { ConfirmState } from '@/features/booking/components/confirm-button';
import { useStaggerIn } from '@/lib/motion/hooks';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export default function ResourceDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const user = useAuthStore((state) => state.user);
  const resources = useResources();
  const resource = resources.data?.find((item) => item.id === id);

  const requestedDate = params.get('date');
  const timezone = resource?.timezone ?? 'UTC';
  const date =
    requestedDate && DATE_PATTERN.test(requestedDate)
      ? requestedDate
      : todayInZone(timezone);

  const availability = useAvailability(resource?.id, date);
  const selectedStart = params.get('slot');
  const selectedSlot =
    availability.data?.slots.find((slot) => slot.startAt === selectedStart && slot.available) ??
    null;

  const [confirmState, setConfirmState] = useState<ConfirmState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [conflictStart, setConflictStart] = useState<string | null>(null);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);
  const idempotencyKey = useRef<string>('');
  const shake = useShake();
  const slotAreaRef = useStaggerIn<HTMLDivElement>('.slot', [date, availability.data?.slots.length]);

  useEffect(() => {
    idempotencyKey.current = crypto.randomUUID();
    setConfirmState('idle');
    setError(null);
    setConflictStart(null);
    setConflictMessage(null);
  }, [selectedStart]);

  const mutation = useMutation({
    mutationFn: ({ slot, key }: { slot: Slot; key: string }) =>
      createBooking(
        { resourceId: resource!.id, startAt: slot.startAt, endAt: slot.endAt },
        key,
      ),
    onSuccess: async (booking: Booking) => {
      setConfirmState('success');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['bookings', 'me'] }),
        queryClient.invalidateQueries({ queryKey: ['availability'] }),
      ]);
      window.setTimeout(() => {
        navigate(`/bookings/${booking.id}/confirmed`, { state: { booking } });
      }, 450);
    },
    onError: (cause) => {
      const appError = toAppError(cause);
      setConfirmState('error');
      if (appError.status === 401) {
        redirectToAuth('login');
        return;
      }
      if (appError.isConflict) {
        setConflictStart(selectedStart);
        setConflictMessage(
          'That slot was just taken by someone else. Availability has been refreshed — pick another time.',
        );
        shake(slotAreaRef.current);
        void availability.refetch();
        toast.error('That slot was just taken. Please choose another time.');
      } else {
        setError(appError.message);
        toast.error(appError.message);
      }
    },
  });

  const summaryRef = resource;

  function selectDate(nextDate: string): void {
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.set('date', nextDate);
        next.delete('slot');
        return next;
      },
      { replace: true },
    );
  }

  function selectSlot(slot: Slot): void {
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.set('date', date);
        next.set('slot', slot.startAt);
        return next;
      },
      { replace: true },
    );
  }

  function redirectToAuth(mode: 'login' | 'register'): void {
    const query = params.toString();
    const next = encodeURIComponent(`/resources/${id}${query ? `?${query}` : ''}`);
    navigate(`/${mode}?next=${next}`);
  }

  function confirm(): void {
    if (!user) {
      redirectToAuth('login');
      return;
    }
    if (!selectedSlot || !summaryRef) return;
    if (!idempotencyKey.current) idempotencyKey.current = crypto.randomUUID();
    setConfirmState('pending');
    setError(null);
    mutation.mutate({ slot: selectedSlot, key: idempotencyKey.current });
  }

  if (resources.isPending) {
    return (
      <div className="container-page space-y-6 py-12">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-52 w-full rounded-3xl" />
        <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
        </div>
      </div>
    );
  }

  if (resources.isError) {
    return (
      <div className="container-page py-16">
        <EmptyState
          icon={<RefreshCw className="h-8 w-8" />}
          title="Could not load this resource"
          description="Check that the gateway is running, then try again."
          action={<Button onClick={() => resources.refetch()}>Retry</Button>}
        />
      </div>
    );
  }

  if (!resource) {
    return (
      <div className="container-page py-16">
        <EmptyState
          icon={<CalendarX2 className="h-8 w-8" />}
          title="Resource not found"
          description="It may have been deactivated by an administrator."
          action={
            <Link to="/resources">
              <Button variant="outline">Back to resources</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const slots = availability.data?.slots ?? [];
  const dateLabel = formatLongDate(date, resource.timezone);

  const summary =
    selectedSlot && summaryRef ? (
      <BookingSummary
        resource={summaryRef}
        slot={selectedSlot}
        date={date}
        isAuthenticated={Boolean(user)}
        state={confirmState}
        error={error}
        onConfirm={confirm}
        onSignIn={() => redirectToAuth('login')}
        onSignUp={() => redirectToAuth('register')}
      />
    ) : null;

  return (
    <div className="container-page py-8 sm:py-12">
      <Link to="/resources" className="inline-flex items-center gap-2 text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> All resources
      </Link>

      <div className="mt-6 overflow-hidden rounded-3xl border border-line bg-surface">
        <div className="grid md:grid-cols-[1.1fr_0.9fr]">
          <div className="p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="accent">{resource.type}</Badge>
              {resource.active ? <Badge tone="success">Accepting bookings</Badge> : <Badge>Inactive</Badge>}
            </div>
            <h1 className="mt-4 text-4xl sm:text-5xl">{resource.name}</h1>
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
              <span className="inline-flex items-center gap-1.5"><Globe2 className="h-4 w-4" /> {resource.timezone}</span>
              <span className="inline-flex items-center gap-1.5"><Clock3 className="h-4 w-4" /> {resource.slotMinutes}-minute slots</span>
              <span className="inline-flex items-center gap-1.5"><CalendarX2 className="h-4 w-4" /> Up to {resource.maxBookingMinutes} minutes</span>
            </div>
            <p className="mt-5 max-w-xl text-sm leading-relaxed text-muted">
              Choose a date and an available time. Times are shown in {resource.timezone}; the
              confirmation email includes the same timezone.
            </p>
          </div>
          <ResourceVisual resource={resource} className="h-full min-h-52 md:min-h-full" />
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <section className="min-w-0">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-semibold">Choose a time</h2>
              <p className="mt-1 text-sm text-muted" aria-live="polite">{dateLabel}</p>
            </div>
            {availability.isFetching ? (
              <span className="inline-flex items-center gap-2 text-xs text-muted">
                <RefreshCw className="h-3.5 w-3.5 animate-spin" /> Checking availability
              </span>
            ) : null}
          </div>

          <div className="mt-4">
            <DateStrip timezone={resource.timezone} selectedDate={date} onSelect={selectDate} />
          </div>

          {conflictMessage ? (
            <div role="status" className="mt-4 rounded-xl border border-danger/25 bg-danger/10 px-4 py-3 text-sm text-danger">
              {conflictMessage}
            </div>
          ) : null}

          <div ref={slotAreaRef} className="mt-6">
            {availability.isPending ? (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {Array.from({ length: 8 }, (_, index) => (
                  <Skeleton key={index} className="h-16" />
                ))}
              </div>
            ) : availability.isError ? (
              <EmptyState
                icon={<RefreshCw className="h-7 w-7" />}
                title="Availability unavailable"
                description="We could not load slots for this date."
                action={<Button size="sm" variant="outline" onClick={() => availability.refetch()}>Try again</Button>}
              />
            ) : (
              <SlotGrid
                slots={slots}
                timezone={resource.timezone}
                date={date}
                resourceName={resource.name}
                selectedStart={selectedStart}
                conflictStart={conflictStart}
                disabled={confirmState === 'pending'}
                onSelect={selectSlot}
              />
            )}
          </div>

          <div className="mt-6 rounded-2xl border border-line bg-surface/60 p-4 text-xs leading-relaxed text-muted">
            <p className="font-semibold text-ink">Availability rules</p>
            <p className="mt-1">
              {resource.availabilityRules
                .map((rule) => `${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][rule.dayOfWeek - 1]} ${rule.start}–${rule.end}`)
                .join(' · ')}
            </p>
          </div>
        </section>

        <div className="hidden lg:block">
          {summary ?? (
            <div className="card-surface p-5 text-sm text-muted lg:sticky lg:top-24">
              <p className="eyebrow">Your selection</p>
              <p className="mt-3">Pick an available slot to see the booking summary.</p>
            </div>
          )}
        </div>
      </div>

      {summary ? (
        <div className="mt-8 lg:hidden">{summary}</div>
      ) : null}
    </div>
  );
}
