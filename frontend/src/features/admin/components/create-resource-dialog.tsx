import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import {
  createResourceSchema,
  type CreateResourceValues,
} from '@/features/auth/schemas';
import { useCreateResource } from '../hooks';
import { toAppError } from '@/lib/api/errors';

const TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Los_Angeles',
  'Australia/Sydney',
];

export function CreateResourceDialog() {
  const [open, setOpen] = useState(false);
  const create = useCreateResource();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateResourceValues>({
    resolver: zodResolver(createResourceSchema),
    defaultValues: {
      name: '',
      type: 'ROOM',
      timezone: 'UTC',
      slotMinutes: 30,
      maxBookingMinutes: 120,
      dayOfWeek: 1,
      start: '09:00',
      end: '17:00',
    },
  });

  const error = create.error ? toAppError(create.error).message : null;

  function submit(values: CreateResourceValues): void {
    create.mutate(
      {
        name: values.name,
        type: values.type,
        timezone: values.timezone,
        slotMinutes: values.slotMinutes,
        maxBookingMinutes: values.maxBookingMinutes,
        availabilityRules: [
          { dayOfWeek: values.dayOfWeek, start: values.start, end: values.end },
        ],
      },
      {
        onSuccess: () => {
          toast.success('Resource created');
          reset();
          setOpen(false);
        },
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button onClick={() => setOpen(true)}>New resource</Button>
      <DialogContent side="right" className="overflow-y-auto">
        <DialogTitle className="text-2xl">New resource</DialogTitle>
        <DialogDescription className="mt-1 text-sm text-muted">
          Define one weekly availability window. More can be added later.
        </DialogDescription>

        <form onSubmit={handleSubmit(submit)} className="mt-5 space-y-4" noValidate>
          <Field label="Name" htmlFor="resource-name" error={errors.name?.message}>
            <Input id="resource-name" placeholder="Consultation Room 3" {...register('name')} />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Type" htmlFor="resource-type" error={errors.type?.message}>
              <select
                id="resource-type"
                className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15"
                {...register('type')}
              >
                <option value="DOCTOR">Clinician</option>
                <option value="ROOM">Room</option>
                <option value="STYLIST">Studio</option>
              </select>
            </Field>
            <Field label="Timezone" htmlFor="resource-timezone" error={errors.timezone?.message}>
              <Input id="resource-timezone" list="timezones" {...register('timezone')} />
              <datalist id="timezones">
                {TIMEZONES.map((zone) => <option key={zone} value={zone} />)}
              </datalist>
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Slot minutes" htmlFor="slot-minutes" error={errors.slotMinutes?.message}>
              <Input id="slot-minutes" type="number" min={5} max={240} {...register('slotMinutes')} />
            </Field>
            <Field label="Max booking minutes" htmlFor="max-minutes" error={errors.maxBookingMinutes?.message}>
              <Input id="max-minutes" type="number" min={5} max={480} {...register('maxBookingMinutes')} />
            </Field>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Field label="Day" htmlFor="day" error={errors.dayOfWeek?.message}>
              <select
                id="day"
                className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm focus:border-accent focus:outline-none"
                {...register('dayOfWeek')}
              >
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, index) => (
                  <option key={day} value={index + 1}>{day}</option>
                ))}
              </select>
            </Field>
            <Field label="From" htmlFor="start" error={errors.start?.message}>
              <Input id="start" type="time" {...register('start')} />
            </Field>
            <Field label="To" htmlFor="end" error={errors.end?.message}>
              <Input id="end" type="time" {...register('end')} />
            </Field>
          </div>

          {error ? (
            <p role="alert" className="rounded-xl border border-danger/25 bg-danger/10 px-3 py-2 text-sm text-danger">
              {error}
            </p>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={create.isPending}>Create resource</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
