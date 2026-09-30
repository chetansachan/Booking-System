import { useRef } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, Check, Clock3, Mail, MapPin, Ticket } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Skeleton, EmptyState } from '@/components/ui/skeleton';
import { listMyBookings } from '@/lib/api/bookings';
import type { Booking } from '@/lib/api/types';
import { useResources } from '@/features/resources/hooks';
import { formatBookingRange } from '@/lib/time';
import { gsap, useGSAP } from '@/lib/motion/gsap';
import { dur, ease } from '@/lib/motion/tokens';

interface ConfirmationState {
  booking?: Booking;
}

export default function ConfirmationPage() {
  const { id } = useParams();
  const location = useLocation();
  const state = (location.state ?? {}) as ConfirmationState;
  const ticketRef = useRef<HTMLDivElement>(null);
  const resources = useResources();

  const bookings = useQuery({
    queryKey: ['bookings', 'me'],
    queryFn: listMyBookings,
    enabled: !state.booking,
  });

  const booking = state.booking ?? bookings.data?.find((item) => item.id === id);
  const resource = resources.data?.find((item) => item.id === booking?.resourceId);
  const timezone = resource?.timezone ?? 'UTC';

  useGSAP(
    () => {
      if (!ticketRef.current || !booking) return;
      const media = gsap.matchMedia();
      media.add('(prefers-reduced-motion: no-preference)', () => {
        const timeline = gsap.timeline({ defaults: { ease: ease.out } });
        timeline
          .fromTo(
            ticketRef.current,
            { autoAlpha: 0, y: 30, rotateX: -8 },
            { autoAlpha: 1, y: 0, rotateX: 0, duration: dur.lg },
          )
          .fromTo(
            '[data-confirm-reveal]',
            { autoAlpha: 0, y: 12 },
            { autoAlpha: 1, y: 0, duration: dur.md, stagger: 0.06 },
            '-=0.45',
          );
      });
      return () => media.revert();
    },
    { scope: ticketRef, dependencies: [booking?.id] },
  );

  if (!state.booking && bookings.isPending) {
    return (
      <div className="container-page py-16">
        <Skeleton className="mx-auto h-96 max-w-2xl rounded-3xl" />
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="container-page py-16">
        <EmptyState
          icon={<Ticket className="h-8 w-8" />}
          title="Booking not found"
          description="It may belong to another account or the demo data was reset."
          action={
            <Link to="/me/bookings">
              <Button variant="outline">My bookings</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="container-page py-12 sm:py-16">
      <div className="mx-auto max-w-2xl text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-success/15 text-success">
          <Check className="h-7 w-7" />
        </div>
        <h1 className="mt-5 text-4xl sm:text-5xl">You're booked.</h1>
        <p className="mt-3 text-muted">
          A confirmation is on its way. Keep this ticket for the details.
        </p>
      </div>

      <div
        ref={ticketRef}
        className="relative mx-auto mt-10 max-w-2xl overflow-hidden rounded-3xl border border-line bg-surface shadow-lift"
      >
        <div className="flex items-center justify-between gap-4 border-b border-dashed border-line bg-accent-soft/60 px-6 py-5">
          <div>
            <p className="eyebrow">Booking ticket</p>
            <p className="mt-1 font-mono text-sm text-accent">#{booking.id.slice(0, 8).toUpperCase()}</p>
          </div>
          <StatusBadge status={booking.status} />
        </div>

        <div className="space-y-6 p-6 sm:p-8">
          <div data-confirm-reveal>
            <p className="eyebrow">Resource</p>
            <h2 className="mt-1 text-2xl font-semibold">{booking.resourceName}</h2>
            <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-muted">
              <MapPin className="h-4 w-4" /> {timezone}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div data-confirm-reveal className="rounded-2xl border border-line p-4">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                <CalendarDays className="h-3.5 w-3.5" /> When
              </p>
              <p className="mt-2 text-sm font-medium">
                {formatBookingRange(booking.startAt, booking.endAt, timezone)}
              </p>
            </div>
            <div data-confirm-reveal className="rounded-2xl border border-line p-4">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                <Clock3 className="h-3.5 w-3.5" /> Status
              </p>
              <p className="mt-2 text-sm font-medium">Confirmed in the booking database</p>
            </div>
          </div>

          <div data-confirm-reveal className="rounded-2xl border border-line bg-surface-2/50 p-4">
            <p className="eyebrow">What happens next</p>
            <ol className="mt-3 space-y-3">
              <li className="flex gap-3">
                <span className="mt-0.5 grid h-5 w-5 place-items-center rounded-full bg-success text-white">
                  <Check className="h-3 w-3" />
                </span>
                <div>
                  <p className="text-sm font-medium">Booking confirmed</p>
                  <p className="text-xs text-muted">Written atomically with an outbox event.</p>
                </div>
              </li>
              <li className="flex gap-3">
                <span className="mt-0.5 grid h-5 w-5 place-items-center rounded-full border border-warn/50 bg-warn/10 text-warn">
                  <Mail className="h-3 w-3" />
                </span>
                <div>
                  <p className="text-sm font-medium">Confirmation email on its way</p>
                  <p className="text-xs text-muted">
                    The notification service retries transient SMTP failures. This demo logs the
                    email instead of sending it.
                  </p>
                </div>
              </li>
            </ol>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link to="/me/bookings">
              <Button>Manage my bookings</Button>
            </Link>
            <Link to="/resources">
              <Button variant="outline">Book something else</Button>
            </Link>
          </div>
        </div>

        <div className="relative h-6 bg-surface">
          <div className="absolute -left-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-bg" />
          <div className="absolute -right-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-bg" />
        </div>
      </div>

      <div className="mx-auto mt-8 flex max-w-2xl flex-wrap items-center justify-center gap-3 text-xs text-muted">
        <Badge tone="muted">Booking ID {booking.id.slice(0, 8)}</Badge>
        <span>Need to change it? Reschedule from My bookings before the 2-hour cutoff.</span>
      </div>
    </div>
  );
}
