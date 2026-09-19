import type { NextFunction, Request, Response } from 'express';
import {
  CORRELATION_ID_HEADER,
  correlationMiddleware,
  getCorrelationId,
  resolveCorrelationId,
  runWithCorrelationId,
  type RequestWithCorrelation,
} from '@app/common';

function invoke(headers: Record<string, string | string[] | undefined>) {
  const request = { headers } as unknown as RequestWithCorrelation;
  const setHeader = jest.fn();
  const response = { setHeader } as unknown as Response;
  let seen: string | undefined;
  const next: NextFunction = () => {
    seen = getCorrelationId();
  };

  correlationMiddleware(request, response, next);

  return { request, setHeader, seen: () => seen };
}

describe('correlationMiddleware', () => {
  it('reuses a valid incoming correlation id', () => {
    const result = invoke({ [CORRELATION_ID_HEADER]: 'client-correlation-1' });

    expect(result.request.correlationId).toBe('client-correlation-1');
    expect(result.setHeader).toHaveBeenCalledWith(
      CORRELATION_ID_HEADER,
      'client-correlation-1',
    );
    expect(result.seen()).toBe('client-correlation-1');
  });

  it('generates an id when the header is missing', () => {
    const result = invoke({});

    expect(result.request.correlationId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
    expect(result.setHeader).toHaveBeenCalledWith(
      CORRELATION_ID_HEADER,
      result.request.correlationId,
    );
  });

  it('replaces an unsafe correlation id', () => {
    const result = invoke({ [CORRELATION_ID_HEADER]: 'bad id with spaces\n' });

    expect(result.request.correlationId).not.toContain(' ');
    expect(result.request.correlationId).not.toContain('\n');
    expect(result.seen()).toBe(result.request.correlationId);
  });

  it('accepts an array header by using the first value', () => {
    const result = invoke({ [CORRELATION_ID_HEADER]: ['first-id', 'second-id'] });

    expect(result.request.correlationId).toBe('first-id');
  });
});

describe('correlation context helpers', () => {
  it('prefers an explicit id over the ambient one', () => {
    runWithCorrelationId('ambient', () => {
      expect(resolveCorrelationId('explicit')).toBe('explicit');
    });
  });

  it('falls back to the ambient id', () => {
    runWithCorrelationId('ambient', () => {
      expect(resolveCorrelationId()).toBe('ambient');
    });
  });

  it('generates an id outside any context', () => {
    expect(getCorrelationId()).toBeUndefined();
    expect(resolveCorrelationId()).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('ignores an invalid explicit id', () => {
    runWithCorrelationId('ambient', () => {
      expect(resolveCorrelationId('invalid id')).toBe('ambient');
    });
  });

  it('scopes the context to the callback', () => {
    runWithCorrelationId('scoped', () => {
      expect(getCorrelationId()).toBe('scoped');
    });
    expect(getCorrelationId()).toBeUndefined();
  });
});
