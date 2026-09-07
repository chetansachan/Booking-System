import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const CORRELATION_ID_HEADER = 'x-correlation-id';
const CORRELATION_ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;

interface CorrelationStore {
  correlationId: string;
}

const storage = new AsyncLocalStorage<CorrelationStore>();

export interface RequestWithCorrelation extends Request {
  correlationId?: string;
}

export function correlationMiddleware(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers[CORRELATION_ID_HEADER];
  const incoming = Array.isArray(header) ? header[0] : header;
  const correlationId =
    typeof incoming === 'string' && CORRELATION_ID_PATTERN.test(incoming) ? incoming : randomUUID();

  (req as RequestWithCorrelation).correlationId = correlationId;
  res.setHeader(CORRELATION_ID_HEADER, correlationId);
  storage.run({ correlationId }, next);
}

export function runWithCorrelationId<T>(correlationId: string, fn: () => T): T {
  return storage.run({ correlationId }, fn);
}

export function getCorrelationId(): string | undefined {
  return storage.getStore()?.correlationId;
}

/**
 * Prefer an explicit id (propagated in an RPC payload or event) over the
 * ambient one, and fall back to a fresh id for scheduled/background work.
 */
export function resolveCorrelationId(explicit?: string): string {
  if (typeof explicit === 'string' && CORRELATION_ID_PATTERN.test(explicit)) return explicit;
  return getCorrelationId() ?? randomUUID();
}

export function isValidCorrelationId(value: string): boolean {
  return CORRELATION_ID_PATTERN.test(value);
}
