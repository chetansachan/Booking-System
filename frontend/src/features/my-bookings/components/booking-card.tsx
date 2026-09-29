import { CalendarClock, Clock3, MapPin, RotateCcw, XCircle } from 'lucide-react';
import type { Booking, Resource } from '@/lib/api/types';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatBookingRange, isFuture } from '@/lib/time';

export function BookingCard({
  booking,
  resource,
  onCancel,
  onReschedule,
}: {
  booking: Booking;
  resource?: Resource;
  onCancel: (booking: Booking) => void;
  onReschedule: (booking: Booking) => void;
}) {
  const timezone = resource?.timezone ?? 'UTC';
  const canManage = booking.status === 'CONFIRMED' && isFuture(booking.startAt);

  return (
    <article className="card-surface flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-lg font-semibold">{booking.resourceName}</h3>
          <StatusBadge status={booking.status} />
          {booking.status === 'CONFIRMED' && isFuture(booking.startAt) ? (
            <Badge tone="accent">Upcoming</Badge>
          ) : null}
        </div>
        <p className="inline-flex items-center gap-2 text-sm text-muted">
          <CalendarClock className="h-4 w-4 shrink-0" />
          {formatBookingRange(booking.startAt, booking.endAt, timezone)}
        </p>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
          <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {timezone}</span>
          <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" /> Booking #{booking.id.slice(0, 8)}</span>
          {booking.cancelReason ? <span>Reason: {booking.cancelReason}</span> : null}
        </p>
      </div>

      {canManage ? (
        <div className="flex shrink-0 gap-2">
          <Button variant="outline" size="sm" onClick={() => onReschedule(booking)}>
            <RotateCcw className="h-3.5 w-3.5" /> Reschedule
          </Button>
          <Button variant="ghost" size="sm" onClick={() => onCancel(booking)}>
            <XCircle className="h-3.5 w-3.5" /> Cancel
          </Button>
        </div>
      ) : null}
    </article>
  );
}
