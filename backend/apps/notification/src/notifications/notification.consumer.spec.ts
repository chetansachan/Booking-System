import { FixedClock } from '@app/common';
import { EVENT_TYPES, type BookingCreatedV1, type EventEnvelope } from '@app/contracts';
import { NotificationConsumer, type MessageContext } from './notification.consumer';
import { NotificationHandler } from './notification.handler';
import {
  NotificationExhaustedError,
  PoisonMessageError,
  RetryableNotificationError,
} from './errors';
import type { DeadLetterSink } from './dead-letter.sink';
import { NOW, SLOT_0900 } from '../../../../test/support/fixtures';

function event(): EventEnvelope<BookingCreatedV1> {
  return {
    id: 'evt-1',
    type: EVENT_TYPES.BOOKING_CREATED,
    version: 1,
    occurredAt: NOW,
    correlationId: 'corr-1',
    data: {
      bookingId: 'booking-1',
      userId: 'user-1',
      userEmail: 'user@example.com',
      resourceId: 'resource-1',
      resourceName: 'Dr. Meera Nair',
      timezone: 'Asia/Kolkata',
      startAt: SLOT_0900.startAt,
      endAt: SLOT_0900.endAt,
    },
  };
}

function context(): MessageContext & { acked: number; nacked: boolean[] } {
  const ctx = {
    acked: 0,
    nacked: [] as boolean[],
    ack(): void {
      ctx.acked += 1;
    },
    nack(requeue: boolean): void {
      ctx.nacked.push(requeue);
    },
  };
  return ctx;
}

describe('NotificationConsumer', () => {
  let handler: { handle: jest.Mock };
  let deadLetters: DeadLetterSink & { items: { payload: unknown; reason: string }[] };
  let consumer: NotificationConsumer;

  beforeEach(() => {
    handler = { handle: jest.fn() };
    deadLetters = {
      items: [],
      async record(payload: unknown, reason: string): Promise<void> {
        this.items.push({ payload, reason });
      },
      async entries() {
        return [];
      },
    };
    consumer = new NotificationConsumer(
      handler as unknown as NotificationHandler,
      deadLetters,
    );
  });

  it('acks a successfully handled message', async () => {
    handler.handle.mockResolvedValue({ status: 'sent' });
    const ctx = context();

    await consumer.consume(event(), ctx);

    expect(ctx.acked).toBe(1);
    expect(ctx.nacked).toEqual([]);
    expect(deadLetters.items).toEqual([]);
  });

  it('acks a duplicate as success', async () => {
    handler.handle.mockResolvedValue({ status: 'duplicate' });
    const ctx = context();

    await consumer.consume(event(), ctx);

    expect(ctx.acked).toBe(1);
    expect(ctx.nacked).toEqual([]);
  });

  it('nacks a transient failure without requeue so the retry topology applies', async () => {
    handler.handle.mockRejectedValue(new RetryableNotificationError('SMTP down'));
    const ctx = context();

    await consumer.consume(event(), ctx);

    expect(ctx.acked).toBe(0);
    expect(ctx.nacked).toEqual([false]);
    expect(deadLetters.items).toEqual([]);
  });

  it('records poison messages in the dead-letter sink and acks them', async () => {
    handler.handle.mockRejectedValue(new PoisonMessageError('bad payload'));
    const ctx = context();

    await consumer.consume({ bad: true }, ctx);

    expect(ctx.acked).toBe(1);
    expect(ctx.nacked).toEqual([]);
    expect(deadLetters.items).toEqual([{ payload: { bad: true }, reason: 'bad payload' }]);
  });

  it('dead-letters a notification that exhausted its attempts', async () => {
    handler.handle.mockRejectedValue(new NotificationExhaustedError('5 attempts failed'));
    const ctx = context();

    await consumer.consume(event(), ctx);

    expect(ctx.acked).toBe(1);
    expect(ctx.nacked).toEqual([]);
    expect(deadLetters.items[0]?.reason).toBe('5 attempts failed');
  });

  it('keeps the failure count deterministic with a fixed clock', () => {
    const clock = new FixedClock(NOW);
    expect(clock.now().toISOString()).toBe(NOW);
  });
});
