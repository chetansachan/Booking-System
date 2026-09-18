import { randomUUID } from 'node:crypto';

export type NotificationStatus = 'PENDING' | 'SENT' | 'FAILED';

export interface NotificationRecord {
  id: string;
  messageId: string;
  recipient: string;
  template: string;
  status: NotificationStatus;
  attempts: number;
  lastError: string | null;
  createdAt: Date;
  updatedAt: Date;
  sentAt: Date | null;
}

export const NOTIFICATION_STORE = Symbol('NOTIFICATION_STORE');

export type BeginResult =
  | { outcome: 'new' | 'retry'; record: NotificationRecord }
  | { outcome: 'duplicate' };

export interface NotificationStore {
  /**
   * Dedupe gate. Returns `duplicate` for a message already processed (or one
   * currently being processed by another consumer). A failed message can be
   * retried until maxAttempts is reached.
   */
  begin(
    messageId: string,
    recipient: string,
    template: string,
    now: Date,
  ): Promise<BeginResult>;
  markSent(recordId: string, messageId: string, at: Date): Promise<void>;
  markFailed(recordId: string, error: string, at: Date): Promise<void>;
  isProcessed(messageId: string): Promise<boolean>;
  findAll(): Promise<NotificationRecord[]>;
}

export const NOTIFICATION_OPTIONS = Symbol('NOTIFICATION_OPTIONS');

export interface NotificationOptions {
  maxAttempts: number;
  /** A PENDING row younger than this is considered in-flight, not crashed. */
  leaseMs: number;
}

export const DEFAULT_NOTIFICATION_OPTIONS: NotificationOptions = {
  maxAttempts: 5,
  leaseMs: 30_000,
};
