import { Inject, Injectable } from '@nestjs/common';
import {
  EVENT_TYPES,
  type EventEnvelope,
} from '@app/contracts';
import { CLOCK, type Clock } from '@app/common';
import { EMAIL_RENDERER, type EmailRenderer } from '../mail/template-email.renderer';
import { MAILER, type Mailer } from '../mail/mailer';
import { PoisonMessageError, RetryableNotificationError } from './errors';
import {
  NOTIFICATION_STORE,
  type NotificationRecord,
  type NotificationStore,
} from './notification.store';

const SUPPORTED_TYPES: ReadonlySet<string> = new Set(Object.values(EVENT_TYPES));
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const REQUIRED_FIELDS: Record<string, readonly string[]> = {
  [EVENT_TYPES.USER_REGISTERED]: ['userId', 'email', 'displayName', 'role'],
  [EVENT_TYPES.BOOKING_CREATED]: [
    'bookingId',
    'userId',
    'userEmail',
    'resourceId',
    'resourceName',
    'timezone',
    'startAt',
    'endAt',
  ],
  [EVENT_TYPES.BOOKING_CANCELLED]: [
    'bookingId',
    'userId',
    'userEmail',
    'resourceId',
    'resourceName',
    'timezone',
    'startAt',
    'endAt',
    'cancelledAt',
  ],
  [EVENT_TYPES.BOOKING_RESCHEDULED]: [
    'bookingId',
    'userId',
    'userEmail',
    'resourceId',
    'resourceName',
    'timezone',
    'previousStartAt',
    'previousEndAt',
    'startAt',
    'endAt',
  ],
};

const TEMPLATE_NAMES: Record<string, string> = {
  [EVENT_TYPES.USER_REGISTERED]: 'welcome',
  [EVENT_TYPES.BOOKING_CREATED]: 'booking-created',
  [EVENT_TYPES.BOOKING_CANCELLED]: 'booking-cancelled',
  [EVENT_TYPES.BOOKING_RESCHEDULED]: 'booking-rescheduled',
};

export interface HandleResult {
  status: 'sent' | 'duplicate';
}

/**
 * One delivery attempt: validate -> dedupe/claim -> render -> send -> record.
 *
 * A send failure is retryable and propagates to the consumer, which nacks the
 * message. A malformed payload is poison and goes straight to the DLQ.
 */
@Injectable()
export class NotificationHandler {
  constructor(
    @Inject(NOTIFICATION_STORE) private readonly store: NotificationStore,
    @Inject(MAILER) private readonly mailer: Mailer,
    @Inject(EMAIL_RENDERER) private readonly renderer: EmailRenderer,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async handle(raw: unknown): Promise<HandleResult> {
    const envelope = assertEnvelope(raw);
    const template = templateFor(envelope.type);
    const recipient = recipientFor(envelope);

    let rendered: { subject: string; html: string; text: string };
    try {
      rendered = this.renderer.render(envelope);
    } catch (error) {
      if (error instanceof PoisonMessageError) throw error;
      throw new PoisonMessageError(
        `Template rendering failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    const begun = await this.store.begin(
      envelope.id,
      recipient,
      template,
      this.clock.now(),
    );
    if (begun.outcome === 'duplicate') return { status: 'duplicate' };

    try {
      await this.mailer.send({
        to: recipient,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        messageId: envelope.id,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.store.markFailed(begun.record.id, message, this.clock.now());
      throw new RetryableNotificationError(
        `Delivery failed for event ${envelope.id}: ${message}`,
      );
    }

    await this.store.markSent(begun.record.id, envelope.id, this.clock.now());
    return { status: 'sent' };
  }

  /** Exposed for diagnostics/tests. */
  async records(): Promise<NotificationRecord[]> {
    return this.store.findAll();
  }
}

function assertEnvelope(raw: unknown): EventEnvelope<Record<string, unknown>> {
  if (typeof raw !== 'object' || raw === null) {
    throw new PoisonMessageError('Event payload must be an object');
  }
  const candidate = raw as Partial<EventEnvelope<Record<string, unknown>>>;

  if (typeof candidate.id !== 'string' || candidate.id.length === 0) {
    throw new PoisonMessageError('Event is missing a stable id');
  }
  if (typeof candidate.type !== 'string' || !SUPPORTED_TYPES.has(candidate.type)) {
    throw new PoisonMessageError(`Unsupported event type "${String(candidate.type)}"`);
  }
  if (candidate.version !== 1) {
    throw new PoisonMessageError(`Unsupported event version "${String(candidate.version)}"`);
  }
  if (typeof candidate.correlationId !== 'string' || candidate.correlationId.length === 0) {
    throw new PoisonMessageError('Event is missing correlationId');
  }
  if (typeof candidate.data !== 'object' || candidate.data === null) {
    throw new PoisonMessageError('Event is missing data');
  }

  const required = REQUIRED_FIELDS[candidate.type] ?? [];
  for (const field of required) {
    const value = candidate.data[field];
    if (typeof value !== 'string' || value.length === 0) {
      throw new PoisonMessageError(`Event "${candidate.type}" is missing field "${field}"`);
    }
  }

  return candidate as EventEnvelope<Record<string, unknown>>;
}

function templateFor(type: string): string {
  const template = TEMPLATE_NAMES[type];
  if (!template) throw new PoisonMessageError(`No template registered for "${type}"`);
  return template;
}

function recipientFor(envelope: EventEnvelope<Record<string, unknown>>): string {
  const raw =
    envelope.type === EVENT_TYPES.USER_REGISTERED
      ? envelope.data.email
      : envelope.data.userEmail;
  if (typeof raw !== 'string' || !EMAIL_PATTERN.test(raw)) {
    throw new PoisonMessageError('Event does not contain a valid recipient email');
  }
  return raw;
}
