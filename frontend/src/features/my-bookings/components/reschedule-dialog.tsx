import { useEffect, useState } from 'react';
import { DateTime } from 'luxon';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { Booking, Resource, Slot } from '@/lib/api/types';
import { useAvailability } from '@/features/resources/hooks';
import { DateStrip } from '@/features/booking/components/date-strip';
import { SlotGrid } from '@/features/booking/components/slot-grid';
import { formatTimeRange } from '@/lib/time';
import { toAppError } from '@/lib/api/errors';
import { useRescheduleBooking } from '../hooks';

export function RescheduleDialog({
  booking,
  resource,
  onClose,
}: {
  booking: Booking | null;
  resource?: Resource;
  onClose: () => void;
}) {
  const timezone = resource?.timezone ?? 'UTC';
  const initialDate = booking
    ? DateTime.fromISO(booking.startAt, { zone: 'utc' }).setZone(timezone).toISODate() ?? ''
    : '';
  const [date, setDate] = useState(initialDate);
  const [selected, setSelected] = useState<Slot | null>(null);
  const reschedule = useRescheduleBooking();
  const availability = useAvailability(booking?.resourceId, date);
  const error = reschedule.error ? toAppError(reschedule.error).message : null;

  useEffect(() => {
    setDate(initialDate);
    setSelected(null);
    reschedule.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booking?.id]);

  function submit(): void {
    if (!booking || !selected) return;
    reschedule.mutate(
      { bookingId: booking.id, startAt: selected.startAt, endAt: selected.endAt },
      {
        onSuccess: () => {
          toast.success('Booking rescheduled');
          onClose();
        },
      },
    );
  }

  return (
    <Dialog open={Boolean(booking)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent side="right" className="overflow-y-auto">
        <DialogTitle className="text-2xl">Reschedule</DialogTitle>
        <DialogDescription className="mt-1 text-sm text-muted">
          {booking?.resourceName} · currently {booking ? formatTimeRange(booking.startAt, booking.endAt, timezone) : ''}
        </DialogDescription>

        <div className="mt-5">
          <DateStrip
            timezone={timezone}
            selectedDate={date}
            onSelect={(next) => {
              setDate(next);
              setSelected(null);
            }}
          />
        </div>

        <div className="mt-5">
          {availability.isPending ? (
            <p className="text-sm text-muted">Checking availability…</p>
          ) : availability.isError ? (
            <p className="text-sm text-danger">Could not load availability.</p>
          ) : (
            <SlotGrid
              slots={availability.data?.slots ?? []}
              timezone={timezone}
              date={date}
              resourceName={booking?.resourceName ?? 'Resource'}
              selectedStart={selected?.startAt ?? null}
              onSelect={setSelected}
              disabled={reschedule.isPending}
            />
          )}
        </div>

        {error ? (
          <p role="alert" className="mt-4 rounded-xl border border-danger/25 bg-danger/10 px-3 py-2 text-sm text-danger">
            {error}
          </p>
        ) : null}

        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={reschedule.isPending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!selected} loading={reschedule.isPending}>
            {selected
              ? `Move to ${formatTimeRange(selected.startAt, selected.endAt, timezone)}`
              : 'Pick a slot'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
