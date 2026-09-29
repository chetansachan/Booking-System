import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { Booking } from '@/lib/api/types';
import { useCancelBooking } from '../hooks';
import { toAppError } from '@/lib/api/errors';
import { toast } from 'sonner';
import { formatBookingRange } from '@/lib/time';

export function CancelBookingDialog({
  booking,
  onClose,
  timezone = 'UTC',
}: {
  booking: Booking | null;
  onClose: () => void;
  timezone?: string;
}) {
  const [reason, setReason] = useState('');
  const cancel = useCancelBooking();
  const error = cancel.error ? toAppError(cancel.error).message : null;

  function submit(): void {
    if (!booking) return;
    cancel.mutate(
      { bookingId: booking.id, reason: reason.trim() || undefined },
      {
        onSuccess: () => {
          toast.success('Booking cancelled');
          setReason('');
          onClose();
        },
      },
    );
  }

  return (
    <Dialog open={Boolean(booking)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle className="text-2xl">Cancel this booking?</DialogTitle>
        <DialogDescription className="mt-2 text-sm text-muted">
          {booking ? `${booking.resourceName} · ${formatBookingRange(booking.startAt, booking.endAt, timezone)}` : ''}
          <br />
          This is only possible at least two hours before the appointment.
        </DialogDescription>

        <label htmlFor="cancel-reason" className="mt-5 block text-sm font-medium">
          Reason <span className="text-muted">(optional)</span>
        </label>
        <textarea
          id="cancel-reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={3}
          maxLength={500}
          className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3.5 py-3 text-sm focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15"
          placeholder="Tell us why you need to cancel"
        />

        {error ? (
          <p role="alert" className="mt-3 rounded-xl border border-danger/25 bg-danger/10 px-3 py-2 text-sm text-danger">
            {error}
          </p>
        ) : null}

        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={cancel.isPending}>
            Keep booking
          </Button>
          <Button variant="danger" onClick={submit} loading={cancel.isPending}>
            Cancel booking
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
