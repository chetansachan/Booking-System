import { Injectable, Inject } from '@nestjs/common';
import type { EventEnvelope } from '@app/contracts';
import type { EventPublisher } from '@app/common';
import { CLOCK, EVENT_PUBLISHER, type Clock } from '@app/common';
import {
  OUTBOX_OPTIONS,
  OUTBOX_STORE,
  type OutboxOptions,
  type OutboxStore,
} from './outbox.types';
import { DEFAULT_OUTBOX_OPTIONS } from './outbox.types';

export interface RelayResult {
  published: number;
  retried: number;
  deadLettered: number;
}

/**
 * Polls the outbox and publishes events at least once.
 *
 * Failures are retried with exponential backoff and eventually parked as DEAD
 * instead of blocking the queue. Publishing is idempotent at the consumer,
 * which is why at-least-once delivery is acceptable.
 */
@Injectable()
export class OutboxRelay {
  constructor(
    @Inject(OUTBOX_STORE) private readonly store: OutboxStore,
    @Inject(EVENT_PUBLISHER) private readonly publisher: EventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(OUTBOX_OPTIONS) private readonly options: OutboxOptions = DEFAULT_OUTBOX_OPTIONS,
  ) {}

  async runOnce(now: Date = this.clock.now()): Promise<RelayResult> {
    const records = await this.store.claimPending(now, this.options.batchSize);
    const result: RelayResult = { published: 0, retried: 0, deadLettered: 0 };

    for (const record of records) {
      try {
        await this.publisher.publish(record.event);
        await this.store.markPublished(record.id, now);
        result.published += 1;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (record.attempts >= this.options.maxAttempts) {
          await this.store.markDead(record.id, message);
          result.deadLettered += 1;
        } else {
          const delay = this.options.retryBaseMs * 2 ** Math.max(0, record.attempts - 1);
          await this.store.markAttemptFailed(
            record.id,
            message,
            new Date(now.getTime() + Math.min(delay, 60 * 60 * 1000)),
          );
          result.retried += 1;
        }
      }
    }

    return result;
  }
}
