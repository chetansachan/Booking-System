import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, History, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState, Skeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { BookingCard } from '@/features/my-bookings/components/booking-card';
import { CancelBookingDialog } from '@/features/my-bookings/components/cancel-dialog';
import { RescheduleDialog } from '@/features/my-bookings/components/reschedule-dialog';
import { useMyBookings } from '@/features/my-bookings/hooks';
import { useResources } from '@/features/resources/hooks';
import type { Booking } from '@/lib/api/types';
import { isFuture } from '@/lib/time';
import { useStaggerIn } from '@/lib/motion/hooks';

type Tab = 'upcoming' | 'past';

export default function MyBookingsPage() {
  const bookings = useMyBookings();
  const resources = useResources();
  const [tab, setTab] = useState<Tab>('upcoming');
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<Booking | null>(null);

  const groups = useMemo(() => {
    const all = bookings.data ?? [];
    return {
      upcoming: all.filter((booking) => booking.status === 'CONFIRMED' && isFuture(booking.startAt)),
      past: all.filter((booking) => booking.status !== 'CONFIRMED' || !isFuture(booking.startAt)),
    };
  }, [bookings.data]);

  const visible = groups[tab];
  const listRef = useStaggerIn<HTMLDivElement>('[data-booking-card]', [tab, visible.length]);
  const rescheduleResource = resources.data?.find(
    (resource) => resource.id === rescheduleTarget?.resourceId,
  );

  return (
    <div className="container-page py-12 sm:py-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Your time</p>
          <h1 className="mt-3 text-5xl">My bookings</h1>
          <p className="mt-3 max-w-xl text-muted">
            Cancel or reschedule up to two hours before the appointment. Times are shown in each
            resource's timezone.
          </p>
        </div>
        <Link to="/resources">
          <Button>
            <Plus className="h-4 w-4" /> New booking
          </Button>
        </Link>
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <Tabs
          label="Booking history"
          value={tab}
          onChange={setTab}
          items={[
            { value: 'upcoming', label: 'Upcoming', count: groups.upcoming.length },
            { value: 'past', label: 'Past & cancelled', count: groups.past.length },
          ]}
        />
        {bookings.isFetching ? <span className="text-xs text-muted">Refreshing…</span> : null}
      </div>

      {bookings.isPending ? (
        <div className="mt-6 space-y-3">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-32 w-full" />
          ))}
        </div>
      ) : bookings.isError ? (
        <div className="mt-6">
          <EmptyState
            icon={<History className="h-8 w-8" />}
            title="Could not load your bookings"
            description="Check your connection and try again."
            action={<Button variant="outline" onClick={() => bookings.refetch()}>Retry</Button>}
          />
        </div>
      ) : visible.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={<CalendarDays className="h-8 w-8" />}
            title={tab === 'upcoming' ? 'No upcoming bookings' : 'Nothing in your history yet'}
            description={
              tab === 'upcoming'
                ? 'Find a resource and pick a time that works for you.'
                : 'Cancelled and completed appointments will appear here.'
            }
            action={
              tab === 'upcoming' ? (
                <Link to="/resources">
                  <Button>Browse resources</Button>
                </Link>
              ) : undefined
            }
          />
        </div>
      ) : (
        <div ref={listRef} className="mt-6 space-y-3">
          {visible.map((booking) => (
            <div key={booking.id} data-booking-card>
              <BookingCard
                booking={booking}
                resource={resources.data?.find((resource) => resource.id === booking.resourceId)}
                onCancel={setCancelTarget}
                onReschedule={setRescheduleTarget}
              />
            </div>
          ))}
        </div>
      )}

      <CancelBookingDialog
        booking={cancelTarget}
        timezone={
          resources.data?.find((resource) => resource.id === cancelTarget?.resourceId)?.timezone ??
          'UTC'
        }
        onClose={() => setCancelTarget(null)}
      />
      <RescheduleDialog
        booking={rescheduleTarget}
        resource={rescheduleResource}
        onClose={() => setRescheduleTarget(null)}
      />
    </div>
  );
}
