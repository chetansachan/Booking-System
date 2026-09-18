import { FixedClock } from '@app/common';
import {
  EVENT_TYPES,
  type BookingCancelledV1,
  type BookingCreatedV1,
  type BookingRescheduledV1,
  type EventEnvelope,
  type UserRegisteredV1,
} from '@app/contracts';
import { TemplateEmailRenderer } from '../mail/template-email.renderer';
import type { Mailer, MailMessage } from '../mail/mailer';
import { InMemoryNotificationStore } from './in-memory-notification.store';
import { NotificationExhaustedError, PoisonMessageError, RetryableNotificationError } from './errors';
import { NotificationHandler } from './notification.handler';
import { NOW, SLOT_0900 } from '../../../../test/support/fixtures';

class RecordingMailer implements Mailer {
  readonly messages: MailMessage[] = [];
  failures = 0;

  async send(message: MailMessage): Promise<void> {
    if (this.failures > 0) {
      this.failures -= 1;
      throw new Error('SMTP 421 temporary failure');
    }
    this.messages.push(message);
  }
}

function createdEvent(
  overrides: Partial<BookingCreatedV1> = {},
  envelope: Partial<EventEnvelope<BookingCreatedV1>> = {},
): EventEnvelope<BookingCreatedV1> {
  return {
    id: 'evt-booking-1',
    type: EVENT_TYPES.BOOKING_CREATED,
    version: 1,
    occurredAt: NOW,
    correlationId: 'corr-1',
    data: {
      bookingId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      userId: 'user-1',
      userEmail: 'user@example.com',
      resourceId: 'resource-1',
      resourceName: 'Dr. Meera Nair',
      timezone: 'Asia/Kolkata',
      startAt: SLOT_0900.startAt,
      endAt: SLOT_0900.endAt,
      ...overrides,
    },
    ...envelope,
  };
}

describe('NotificationHandler', () => {
  let clock: FixedClock;
  let store: InMemoryNotificationStore;
  let mailer: RecordingMailer;
  let handler: NotificationHandler;

  beforeEach(() => {
    clock = new FixedClock(NOW);
    store = new InMemoryNotificationStore({ maxAttempts: 3, leaseMs: 30_000 });
    mailer = new RecordingMailer();
    handler = new NotificationHandler(store, mailer, new TemplateEmailRenderer(), clock);
  });

  it('sends one email for booking.created', async () => {
    const result = await handler.handle(createdEvent());

    expect(result).toEqual({ status: 'sent' });
    expect(mailer.messages).toHaveLength(1);
    const message = mailer.messages[0];
    expect(message?.to).toBe('user@example.com');
    expect(message?.subject).toBe('Booking confirmed: Dr. Meera Nair');
    expect(message?.text).toContain('Dr. Meera Nair');
    expect(message?.text).toContain('09:00-09:30');
    expect(message?.text).toContain('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    expect(message?.messageId).toBe('evt-booking-1');

    const records = await store.findAll();
    expect(records).toHaveLength(1);
    expect(records[0]?.status).toBe('SENT');
    expect(await store.isProcessed('evt-booking-1')).toBe(true);
  });

  it('does not send the same message twice', async () => {
    await handler.handle(createdEvent());
    const second = await handler.handle(createdEvent());

    expect(second).toEqual({ status: 'duplicate' });
    expect(mailer.messages).toHaveLength(1);
    expect(await store.findAll()).toHaveLength(1);
  });

  it('collapses two concurrent deliveries into one email', async () => {
    const results = await Promise.all([
      handler.handle(createdEvent()),
      handler.handle(createdEvent()),
    ]);

    expect(results.map((result) => result.status).sort()).toEqual(['duplicate', 'sent']);
    expect(mailer.messages).toHaveLength(1);
  });

  it('retries after a transient SMTP failure, then sends once', async () => {
    mailer.failures = 1;

    await expect(handler.handle(createdEvent())).rejects.toBeInstanceOf(
      RetryableNotificationError,
    );
    let records = await store.findAll();
    expect(records[0]?.status).toBe('FAILED');
    expect(records[0]?.attempts).toBe(1);
    expect(records[0]?.lastError).toContain('SMTP 421');

    const retry = await handler.handle(createdEvent());
    expect(retry).toEqual({ status: 'sent' });
    expect(mailer.messages).toHaveLength(1);
    records = await store.findAll();
    expect(records[0]?.status).toBe('SENT');
    expect(records[0]?.attempts).toBe(2);
  });

  it('stops retrying after maxAttempts and surfaces an exhausted error', async () => {
    mailer.failures = 99;

    await expect(handler.handle(createdEvent())).rejects.toBeInstanceOf(
      RetryableNotificationError,
    );
    await expect(handler.handle(createdEvent())).rejects.toBeInstanceOf(
      RetryableNotificationError,
    );
    await expect(handler.handle(createdEvent())).rejects.toBeInstanceOf(
      RetryableNotificationError,
    );
    await expect(handler.handle(createdEvent())).rejects.toBeInstanceOf(
      NotificationExhaustedError,
    );

    expect(mailer.messages).toHaveLength(0);
    const records = await store.findAll();
    expect(records[0]?.attempts).toBe(3);
    expect(records[0]?.status).toBe('FAILED');
  });

  it('treats a malformed payload as poison and sends nothing', async () => {
    await expect(handler.handle(null)).rejects.toBeInstanceOf(PoisonMessageError);
    await expect(handler.handle({})).rejects.toBeInstanceOf(PoisonMessageError);
    await expect(
      handler.handle(createdEvent({}, { type: 'unknown.event' })),
    ).rejects.toBeInstanceOf(PoisonMessageError);
    await expect(
      handler.handle(createdEvent({}, { version: 2 })),
    ).rejects.toBeInstanceOf(PoisonMessageError);

    expect(mailer.messages).toHaveLength(0);
    expect(await store.findAll()).toHaveLength(0);
  });

  it('rejects an event with a missing required field', async () => {
    const event = createdEvent();
    const broken = {
      ...event,
      data: { ...event.data, resourceName: undefined },
    };

    await expect(handler.handle(broken)).rejects.toBeInstanceOf(PoisonMessageError);
    expect(await store.findAll()).toHaveLength(0);
  });

  it('rejects an invalid recipient email', async () => {
    await expect(handler.handle(createdEvent({ userEmail: 'nope' }))).rejects.toBeInstanceOf(
      PoisonMessageError,
    );
  });

  it('rejects an invalid timestamp before creating a delivery record', async () => {
    await expect(
      handler.handle(createdEvent({ startAt: 'not-a-date' })),
    ).rejects.toBeInstanceOf(PoisonMessageError);
    expect(await store.findAll()).toHaveLength(0);
  });

  it('escapes user-controlled values in the HTML body', async () => {
    await handler.handle(
      createdEvent({ resourceName: '<script>alert("xss")</script>' }),
    );

    const html = mailer.messages[0]?.html ?? '';
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('renders the welcome email for user.registered', async () => {
    const event: EventEnvelope<UserRegisteredV1> = {
      id: 'evt-user-1',
      type: EVENT_TYPES.USER_REGISTERED,
      version: 1,
      occurredAt: NOW,
      correlationId: 'corr-1',
      data: {
        userId: 'user-1',
        email: 'new@example.com',
        displayName: 'New User',
        role: 'USER',
      },
    };

    await handler.handle(event);

    expect(mailer.messages[0]?.to).toBe('new@example.com');
    expect(mailer.messages[0]?.subject).toBe('Welcome to Booking Platform');
    expect(mailer.messages[0]?.text).toContain('New User');
  });

  it('renders cancellation reasons', async () => {
    const event: EventEnvelope<BookingCancelledV1> = {
      id: 'evt-cancelled-1',
      type: EVENT_TYPES.BOOKING_CANCELLED,
      version: 1,
      occurredAt: NOW,
      correlationId: 'corr-1',
      data: {
        ...createdEvent().data,
        reason: 'Feeling better',
        cancelledAt: NOW,
      },
    };

    await handler.handle(event);

    expect(mailer.messages[0]?.subject).toBe('Booking cancelled: Dr. Meera Nair');
    expect(mailer.messages[0]?.text).toContain('Feeling better');
  });

  it('renders both old and new times for a reschedule', async () => {
    const event: EventEnvelope<BookingRescheduledV1> = {
      id: 'evt-rescheduled-1',
      type: EVENT_TYPES.BOOKING_RESCHEDULED,
      version: 1,
      occurredAt: NOW,
      correlationId: 'corr-1',
      data: {
        ...createdEvent().data,
        previousStartAt: SLOT_0900.startAt,
        previousEndAt: SLOT_0900.endAt,
        startAt: '2026-11-02T04:30:00.000Z',
        endAt: '2026-11-02T05:00:00.000Z',
      },
    };

    await handler.handle(event);

    const text = mailer.messages[0]?.text ?? '';
    expect(text).toContain('09:00-09:30');
    expect(text).toContain('10:00-10:30');
    expect(mailer.messages[0]?.subject).toBe('Booking rescheduled: Dr. Meera Nair');
  });
});
