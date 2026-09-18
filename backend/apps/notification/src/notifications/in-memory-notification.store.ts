import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { NotificationExhaustedError } from './errors';
import {
  DEFAULT_NOTIFICATION_OPTIONS,
  NOTIFICATION_OPTIONS,
  type BeginResult,
  type NotificationOptions,
  type NotificationRecord,
  type NotificationStore,
} from './notification.store';

/**
 * In-memory implementation of the dedupe + delivery-status store.
 *
 * The unique `messageId` plus the transactionally-inserted row is what makes
 * duplicate RabbitMQ deliveries harmless.
 */
@Injectable()
export class InMemoryNotificationStore implements NotificationStore {
  private readonly records = new Map<string, NotificationRecord>();
  private readonly byMessage = new Map<string, string>();
  private readonly processed = new Set<string>();
  private tail: Promise<void> = Promise.resolve();

  constructor(
    @Inject(NOTIFICATION_OPTIONS)
    private readonly options: NotificationOptions = DEFAULT_NOTIFICATION_OPTIONS,
  ) {}

  async begin(
    messageId: string,
    recipient: string,
    template: string,
    now: Date,
  ): Promise<BeginResult> {
    return this.exclusive(() => {
      if (this.processed.has(messageId)) return { outcome: 'duplicate' };

      const existingId = this.byMessage.get(messageId);
      if (existingId) {
        const existing = this.records.get(existingId);
        if (!existing) return { outcome: 'duplicate' };
        if (existing.status === 'SENT') return { outcome: 'duplicate' };
        if (
          existing.status === 'PENDING' &&
          now.getTime() - existing.updatedAt.getTime() < this.options.leaseMs
        ) {
          // Another consumer is likely working on it right now.
          return { outcome: 'duplicate' };
        }
        if (existing.attempts >= this.options.maxAttempts) {
          throw new NotificationExhaustedError(
            `Notification ${messageId} failed ${existing.attempts} times`,
          );
        }
        const retry: NotificationRecord = {
          ...existing,
          status: 'PENDING',
          attempts: existing.attempts + 1,
          updatedAt: new Date(now),
        };
        this.records.set(existing.id, retry);
        return { outcome: 'retry', record: clone(retry) };
      }

      const record: NotificationRecord = {
        id: randomUUID(),
        messageId,
        recipient,
        template,
        status: 'PENDING',
        attempts: 1,
        lastError: null,
        createdAt: new Date(now),
        updatedAt: new Date(now),
        sentAt: null,
      };
      this.records.set(record.id, record);
      this.byMessage.set(messageId, record.id);
      return { outcome: 'new', record: clone(record) };
    });
  }

  async markSent(recordId: string, messageId: string, at: Date): Promise<void> {
    await this.exclusive(() => {
      const record = this.records.get(recordId);
      if (record) {
        this.records.set(recordId, {
          ...record,
          status: 'SENT',
          sentAt: new Date(at),
          updatedAt: new Date(at),
          lastError: null,
        });
      }
      this.processed.add(messageId);
    });
  }

  async markFailed(recordId: string, error: string, at: Date): Promise<void> {
    await this.exclusive(() => {
      const record = this.records.get(recordId);
      if (!record) return;
      this.records.set(recordId, {
        ...record,
        status: 'FAILED',
        lastError: error,
        updatedAt: new Date(at),
      });
    });
  }

  async isProcessed(messageId: string): Promise<boolean> {
    return this.processed.has(messageId);
  }

  async findAll(): Promise<NotificationRecord[]> {
    return [...this.records.values()].map(clone);
  }

  private async exclusive<T>(fn: () => T): Promise<T> {
    const previous = this.tail;
    let release!: () => void;
    this.tail = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      return fn();
    } finally {
      release();
    }
  }
}

function clone(record: NotificationRecord): NotificationRecord {
  return {
    ...record,
    createdAt: new Date(record.createdAt),
    updatedAt: new Date(record.updatedAt),
    sentAt: record.sentAt ? new Date(record.sentAt) : null,
  };
}
