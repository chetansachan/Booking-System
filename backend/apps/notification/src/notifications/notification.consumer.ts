import { Inject, Injectable } from '@nestjs/common';
import { NotificationExhaustedError, PoisonMessageError } from './errors';
import { DEAD_LETTER_SINK, type DeadLetterSink } from './dead-letter.sink';
import { NotificationHandler } from './notification.handler';

export interface MessageContext {
  ack(): void;
  /**
   * `requeue = false` sends the message to the configured DLX. The retry
   * topology dead-letters it back to the main queue after a TTL.
   */
  nack(requeue: boolean): void;
}

/**
 * Transport-facing consumer. Keeps ack/nack semantics out of the business
 * handler so both can be tested independently.
 *
 * - success/duplicate -> ack
 * - transient failure  -> nack(false), retry TTL re-delivers the message
 * - poison/exhausted   -> record in the dead-letter sink, then ack
 *
 * Terminal failures are deliberately acked: retrying a malformed payload can
 * never succeed, and re-nacking it would loop forever. The sink must be durable
 * in production (DLQ publish and/or a dead_letters table).
 */
@Injectable()
export class NotificationConsumer {
  constructor(
    private readonly handler: NotificationHandler,
    @Inject(DEAD_LETTER_SINK) private readonly deadLetters: DeadLetterSink,
  ) {}

  async consume(raw: unknown, ctx: MessageContext): Promise<void> {
    try {
      await this.handler.handle(raw);
      ctx.ack();
    } catch (error) {
      if (error instanceof PoisonMessageError || error instanceof NotificationExhaustedError) {
        await this.deadLetters.record(raw, error.message);
        ctx.ack();
        return;
      }
      ctx.nack(false);
    }
  }
}
