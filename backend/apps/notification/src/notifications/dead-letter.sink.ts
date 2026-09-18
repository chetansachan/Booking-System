import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '@app/common';

export interface DeadLetterEntry {
  payload: unknown;
  reason: string;
  at: Date;
}

export const DEAD_LETTER_SINK = Symbol('DEAD_LETTER_SINK');

export interface DeadLetterSink {
  record(payload: unknown, reason: string): Promise<void>;
  entries(): Promise<DeadLetterEntry[]>;
}

/**
 * Records messages that must not be retried (poison payloads or exhausted
 * notifications). In production this is the RabbitMQ DLQ plus a DB audit row.
 */
@Injectable()
export class InMemoryDeadLetterSink implements DeadLetterSink {
  private readonly items: DeadLetterEntry[] = [];

  constructor(@Inject(CLOCK) private readonly clock: Clock) {}

  async record(payload: unknown, reason: string): Promise<void> {
    this.items.push({ payload, reason, at: this.clock.now() });
  }

  async entries(): Promise<DeadLetterEntry[]> {
    return this.items.map((entry) => ({ ...entry, at: new Date(entry.at) }));
  }
}
