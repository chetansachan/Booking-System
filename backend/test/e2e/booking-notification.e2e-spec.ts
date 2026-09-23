import { FixedClock, type EventPublisher } from '@app/common';
import {
  DomainError,
  ERROR_CODES,
  EVENT_TYPES,
  type BookingCreatedV1,
  type EventEnvelope,
} from '@app/contracts';
import { AvailabilityService } from '../../apps/booking/src/availability/availability.service';
import { InMemoryBookingStore } from '../../apps/booking/src/bookings/in-memory-booking.store';
import { BookingService } from '../../apps/booking/src/bookings/booking.service';
import { DEFAULT_BOOKING_POLICY } from '../../apps/booking/src/bookings/booking.policy';
import { InMemoryResourceRepository } from '../../apps/booking/src/resources/in-memory-resource.repository';
import { OutboxRelay } from '../../apps/booking/src/outbox/outbox.relay';
import { DEFAULT_OUTBOX_OPTIONS } from '../../apps/booking/src/outbox/outbox.types';
import { InMemoryNotificationStore } from '../../apps/notification/src/notifications/in-memory-notification.store';
import { NotificationHandler } from '../../apps/notification/src/notifications/notification.handler';
import { NotificationConsumer, type MessageContext } from '../../apps/notification/src/notifications/notification.consumer';
import { InMemoryDeadLetterSink } from '../../apps/notification/src/notifications/dead-letter.sink';
import { TemplateEmailRenderer } from '../../apps/notification/src/mail/template-email.renderer';
import type { Mailer, MailMessage } from '../../apps/notification/src/mail/mailer';
import {
  NOW,
  RESOURCE_ID,
  SLOT_0900,
  SLOT_0930,
  SLOT_1000,
  kolkataResource,
} from '../support/fixtures';

class RecordingPublisher implements EventPublisher {
  readonly events: EventEnvelope<unknown>[] = [];

  async publish(event: EventEnvelope<unknown>): Promise<void> {
    this.events.push(event);
  }
}

class RecordingMailer implements Mailer {
  readonly messages: MailMessage[] = [];

  async send(message: MailMessage): Promise<void> {
    this.messages.push(message);
  }
}

function context(): MessageContext & { acked: number; nacked: number[] } {
  const ctx = {
    acked: 0,
    nacked: [] as number[],
    ack(): void {
      ctx.acked += 1;
    },
    nack(requeue: boolean): void {
      ctx.nacked.push(requeue ? 1 : 0);
    },
  };
  return ctx;
}

describe('Booking -> outbox -> notification (e2e, in-process)', () => {
  let clock: FixedClock;
  let store: InMemoryBookingStore;
  let bookingService: BookingService;
  let publisher: RecordingPublisher;
  let relay: OutboxRelay;
  let mailer: RecordingMailer;
  let consumer: NotificationConsumer;
  let deadLetters: InMemoryDeadLetterSink;

  beforeEach(() => {
    clock = new FixedClock(NOW);
    store = new InMemoryBookingStore();
    const resources = new InMemoryResourceRepository([kolkataResource()]);
    bookingService = new BookingService(
      store,
      resources,
      DEFAULT_BOOKING_POLICY,
      clock,
      new AvailabilityService(clock),
    );
    publisher = new RecordingPublisher();
    relay = new OutboxRelay(store, publisher, clock, {
      ...DEFAULT_OUTBOX_OPTIONS,
      maxAttempts: 3,
    });

    mailer = new RecordingMailer();
    const notifications = new InMemoryNotificationStore({ maxAttempts: 3, leaseMs: 30_000 });
    deadLetters = new InMemoryDeadLetterSink(clock);
    consumer = new NotificationConsumer(
      new NotificationHandler(notifications, mailer, new TemplateEmailRenderer(), clock),
      deadLetters,
    );
  });

  async function drain(): Promise<void> {
    await relay.runOnce(clock.now());
    const events = publisher.events.splice(0, publisher.events.length);
    for (const event of events) {
      await consumer.consume(event, context());
    }
  }

  function book(slot: { startAt: string; endAt: string } = SLOT_0900) {
    return bookingService.create({
      resourceId: RESOURCE_ID,
      startAt: slot.startAt,
      endAt: slot.endAt,
      userId: 'user-1',
      userEmail: 'user@example.com',
      idempotencyKey: `key-${slot.startAt}`,
      correlationId: 'corr-flow',
    });
  }

  it('delivers a confirmation email for a new booking', async () => {
    const booking = await book();
    expect(publisher.events).toHaveLength(0); // nothing published inside the DB transaction

    await drain();

    expect(publisher.events).toHaveLength(0);
    expect(mailer.messages).toHaveLength(1);
    expect(mailer.messages[0]?.to).toBe('user@example.com');
    expect(mailer.messages[0]?.subject).toBe('Booking confirmed: Dr. Meera Nair');
    expect(mailer.messages[0]?.text).toContain('09:00-09:30');
    expect(mailer.messages[0]?.messageId).toBeTruthy();
    expect(booking.status).toBe('CONFIRMED');
  });

  it('is idempotent across a duplicate broker delivery', async () => {
    await book();
    await relay.runOnce(clock.now());
    const event = publisher.events[0];
    if (!event) throw new Error('expected an event');

    const first = context();
    await consumer.consume(event, first);
    const second = context();
    await consumer.consume(event, second);

    expect(first.acked).toBe(1);
    expect(second.acked).toBe(1);
    expect(mailer.messages).toHaveLength(1);
  });

  it('sends a cancellation email after a cancellation', async () => {
    const booking = await book();
    await drain();

    await bookingService.cancel({
      bookingId: booking.id,
      userId: 'user-1',
      role: 'USER',
      reason: 'Feeling better',
    });
    await drain();

    expect(mailer.messages).toHaveLength(2);
    expect(mailer.messages[1]?.subject).toBe('Booking cancelled: Dr. Meera Nair');
    expect(mailer.messages[1]?.text).toContain('Feeling better');
  });

  it('sends a reschedule email containing both times', async () => {
    const booking = await book();
    await drain();

    await bookingService.reschedule({
      bookingId: booking.id,
      startAt: SLOT_1000.startAt,
      endAt: '2026-11-02T05:00:00.000Z',
      userId: 'user-1',
      role: 'USER',
    });
    await drain();

    expect(mailer.messages).toHaveLength(2);
    expect(mailer.messages[1]?.subject).toBe('Booking rescheduled: Dr. Meera Nair');
    expect(mailer.messages[1]?.text).toContain('09:00-09:30');
    expect(mailer.messages[1]?.text).toContain('10:00-10:30');
  });

  it('does not send an email when the booking is rejected', async () => {
    await book();
    await drain();

    const attempt = await bookingService
      .create({
        resourceId: RESOURCE_ID,
        startAt: SLOT_0900.startAt,
        endAt: SLOT_0900.endAt,
        userId: 'user-2',
        userEmail: 'other@example.com',
        idempotencyKey: 'conflicting-attempt',
      })
      .catch((error: unknown) => error);
    expect(attempt).toBeInstanceOf(DomainError);
    expect((attempt as DomainError).code).toBe(ERROR_CODES.SLOT_UNAVAILABLE);

    await drain();
    expect(mailer.messages).toHaveLength(1);
  });

  it('publishes nothing twice when the relay runs again', async () => {
    await book();
    await relay.runOnce(clock.now());
    await relay.runOnce(clock.now());

    expect(publisher.events).toHaveLength(1);
    expect(publisher.events[0]?.type).toBe(EVENT_TYPES.BOOKING_CREATED);
    expect((publisher.events[0]?.data as BookingCreatedV1).userEmail).toBe('user@example.com');
  });

  it('keeps the booking when the notification is poison and dead-letters it', async () => {
    await book();

    const poison = {
      id: '',
      type: EVENT_TYPES.BOOKING_CREATED,
      version: 1,
      occurredAt: NOW,
      correlationId: 'corr-flow',
      data: {},
    };
    const ctx = context();
    await consumer.consume(poison, ctx);

    expect(ctx.acked).toBe(1);
    expect(ctx.nacked).toEqual([]);
    expect((await deadLetters.entries())).toHaveLength(1);
    expect(store.count()).toBe(1);
  });

  it('accepts a second, non-overlapping slot', async () => {
    await book(SLOT_0900);
    await book(SLOT_0930);

    await drain();

    expect(store.count()).toBe(2);
    expect(mailer.messages).toHaveLength(2);
  });
});
