import type { EventEnvelope } from '@app/contracts';

export type OutboxStatus = 'PENDING' | 'PUBLISHED' | 'DEAD';

export interface OutboxRecord {
  id: string;
  event: EventEnvelope<unknown>;
  status: OutboxStatus;
  attempts: number;
  createdAt: Date;
  publishedAt: Date | null;
  nextAttemptAt: Date;
  lastError: string | null;
}

export const OUTBOX_STORE = Symbol('OUTBOX_STORE');

export interface OutboxStore {
  /**
   * Atomically lease up to `limit` due records. Implementations must increment
   * `attempts` and set a lease (`nextAttemptAt`) so a second relay instance
   * cannot publish the same row concurrently.
   */
  claimPending(now: Date, limit: number): Promise<OutboxRecord[]>;
  markPublished(id: string, at: Date): Promise<void>;
  markAttemptFailed(id: string, error: string, nextAttemptAt: Date): Promise<void>;
  markDead(id: string, error: string): Promise<void>;
}

export const OUTBOX_OPTIONS = Symbol('OUTBOX_OPTIONS');

export interface OutboxOptions {
  batchSize: number;
  maxAttempts: number;
  retryBaseMs: number;
  /** How long a claimed row is invisible to other relay instances. */
  leaseMs: number;
}

export const DEFAULT_OUTBOX_OPTIONS: OutboxOptions = {
  batchSize: 25,
  maxAttempts: 5,
  retryBaseMs: 1000,
  leaseMs: 30_000,
};
