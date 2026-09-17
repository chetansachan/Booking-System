import { Injectable } from '@nestjs/common';
import { DateTime } from 'luxon';
import {
  EVENT_TYPES,
  type BookingCancelledV1,
  type BookingCreatedV1,
  type BookingRescheduledV1,
  type EventEnvelope,
  type UserRegisteredV1,
} from '@app/contracts';
import { PoisonMessageError } from '../notifications/errors';

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export const EMAIL_RENDERER = Symbol('EMAIL_RENDERER');

export interface EmailRenderer {
  render(event: EventEnvelope<unknown>): RenderedEmail;
}

@Injectable()
export class TemplateEmailRenderer implements EmailRenderer {
  render(event: EventEnvelope<unknown>): RenderedEmail {
    switch (event.type) {
      case EVENT_TYPES.USER_REGISTERED:
        return this.welcome(event.data as UserRegisteredV1);
      case EVENT_TYPES.BOOKING_CREATED:
        return this.bookingCreated(event.data as BookingCreatedV1);
      case EVENT_TYPES.BOOKING_CANCELLED:
        return this.bookingCancelled(event.data as BookingCancelledV1);
      case EVENT_TYPES.BOOKING_RESCHEDULED:
        return this.bookingRescheduled(event.data as BookingRescheduledV1);
      default:
        throw new PoisonMessageError(`Unsupported event type "${event.type}"`);
    }
  }

  private welcome(data: UserRegisteredV1): RenderedEmail {
    const name = escapeHtml(data.displayName);
    return {
      subject: 'Welcome to Booking Platform',
      text: `Hi ${data.displayName}, your account (${data.email}) is ready.`,
      html: `<p>Hi ${name},</p><p>Your account <strong>${escapeHtml(data.email)}</strong> is ready.</p>`,
    };
  }

  private bookingCreated(data: BookingCreatedV1): RenderedEmail {
    const when = formatRange(data.timezone, data.startAt, data.endAt);
    const name = escapeHtml(data.resourceName);
    return {
      subject: `Booking confirmed: ${data.resourceName}`,
      text: `Your booking for ${data.resourceName} is confirmed.\nWhen: ${when}\nBooking ID: ${data.bookingId}`,
      html:
        `<p>Your booking for <strong>${name}</strong> is confirmed.</p>` +
        `<p>When: ${escapeHtml(when)}<br/>Booking ID: <code>${escapeHtml(data.bookingId)}</code></p>`,
    };
  }

  private bookingCancelled(data: BookingCancelledV1): RenderedEmail {
    const when = formatRange(data.timezone, data.startAt, data.endAt);
    const reason = data.reason ? `\nReason: ${data.reason}` : '';
    return {
      subject: `Booking cancelled: ${data.resourceName}`,
      text: `Your booking for ${data.resourceName} at ${when} has been cancelled.${reason}`,
      html:
        `<p>Your booking for <strong>${escapeHtml(data.resourceName)}</strong> at ` +
        `${escapeHtml(when)} has been cancelled.</p>` +
        (data.reason ? `<p>Reason: ${escapeHtml(data.reason)}</p>` : ''),
    };
  }

  private bookingRescheduled(data: BookingRescheduledV1): RenderedEmail {
    const previous = formatRange(data.timezone, data.previousStartAt, data.previousEndAt);
    const next = formatRange(data.timezone, data.startAt, data.endAt);
    return {
      subject: `Booking rescheduled: ${data.resourceName}`,
      text: `Your booking for ${data.resourceName} moved from ${previous} to ${next}.`,
      html:
        `<p>Your booking for <strong>${escapeHtml(data.resourceName)}</strong> was rescheduled.</p>` +
        `<p>From: ${escapeHtml(previous)}<br/>To: ${escapeHtml(next)}</p>`,
    };
  }
}

export function formatRange(timezone: string, startAt: string, endAt: string): string {
  const start = DateTime.fromISO(startAt, { zone: 'utc' }).setZone(timezone);
  const end = DateTime.fromISO(endAt, { zone: 'utc' }).setZone(timezone);
  if (!start.isValid || !end.isValid) {
    throw new PoisonMessageError('Booking event contains an invalid ISO-8601 timestamp');
  }
  const zone = start.offsetNameShort ?? timezone;
  const day = start.toFormat('ccc, dd LLL yyyy');
  const from = start.toFormat('HH:mm');
  const to = end.toFormat('HH:mm');
  const sameDay = start.toISODate() === end.toISODate();
  return sameDay
    ? `${day}, ${from}-${to} (${zone})`
    : `${day} ${from} - ${end.toFormat('ccc, dd LLL yyyy')} ${to} (${zone})`;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
