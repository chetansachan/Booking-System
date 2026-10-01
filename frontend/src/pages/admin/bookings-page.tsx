import { useMemo, useState } from 'react';
import { RefreshCw, XCircle } from 'lucide-react';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { useAdminBookings, useAdminResources } from '@/features/admin/hooks';
import { useCancelBooking } from '@/features/my-bookings/hooks';
import { CancelBookingDialog } from '@/features/my-bookings/components/cancel-dialog';
import type { Booking, BookingStatus } from '@/lib/api/types';
import { formatBookingRange, isFuture } from '@/lib/time';
import { cn } from '@/lib/utils';

type Filter = 'ALL' | BookingStatus;

export default function AdminBookingsPage() {
  const bookings = useAdminBookings();
  const resources = useAdminResources();
  const cancel = useCancelBooking();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [target, setTarget] = useState<Booking | null>(null);

  const filtered = useMemo(() => {
    const all = bookings.data ?? [];
    return filter === 'ALL' ? all : all.filter((booking) => booking.status === filter);
  }, [bookings.data, filter]);

  const timezoneFor = (resourceId: string) =>
    resources.data?.find((resource) => resource.id === resourceId)?.timezone ?? 'UTC';

  function cancelBooking(booking: Booking): void {
    setTarget(booking);
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Operations</p>
          <h1 className="mt-2 text-4xl">Bookings</h1>
          <p className="mt-2 text-sm text-muted">Every confirmed, cancelled and completed range.</p>
        </div>
        <div className="flex items-center gap-2">
          {bookings.isFetching ? <RefreshCw className="h-4 w-4 animate-spin text-muted" /> : null}
          <Tabs
            label="Filter bookings"
            value={filter}
            onChange={setFilter}
            items={[
              { value: 'ALL', label: 'All', count: bookings.data?.length ?? 0 },
              { value: 'CONFIRMED', label: 'Confirmed' },
              { value: 'CANCELLED', label: 'Cancelled' },
            ]}
          />
        </div>
      </header>

      <Card className="overflow-hidden">
        {bookings.isPending ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="h-14" />)}
          </div>
        ) : bookings.isError ? (
          <p className="p-6 text-sm text-danger">Could not load bookings.</p>
        ) : filtered.length === 0 ? (
          <p className="p-6 text-sm text-muted">No bookings match this filter.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-2/60 text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-5 py-3 font-medium">Guest</th>
                  <th className="px-5 py-3 font-medium">Resource</th>
                  <th className="px-5 py-3 font-medium">When</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((booking) => (
                  <tr key={booking.id} className={cn(!isFuture(booking.startAt) && 'text-muted')}>
                    <td className="px-5 py-3">
                      <p className="font-medium">{booking.userEmail ?? booking.userId}</p>
                      <p className="text-xs text-muted">#{booking.id.slice(0, 8)}</p>
                    </td>
                    <td className="px-5 py-3">{booking.resourceName}</td>
                    <td className="px-5 py-3 text-muted">
                      {formatBookingRange(booking.startAt, booking.endAt, timezoneFor(booking.resourceId))}
                    </td>
                    <td className="px-5 py-3"><StatusBadge status={booking.status} /></td>
                    <td className="px-5 py-3 text-right">
                      {booking.status === 'CONFIRMED' ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => cancelBooking(booking)}
                          loading={cancel.isPending && cancel.variables?.bookingId === booking.id}
                        >
                          <XCircle className="h-3.5 w-3.5" /> Cancel
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <CancelBookingDialog
        booking={target}
        timezone={target ? timezoneFor(target.resourceId) : 'UTC'}
        onClose={() => setTarget(null)}
      />
    </div>
  );
}
