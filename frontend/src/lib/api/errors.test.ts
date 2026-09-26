import { describe, expect, it } from 'vitest';
import { AppError, errorMessage, isAppError, toAppError } from './errors';

describe('AppError mapping', () => {
  it('keeps an existing AppError', () => {
    const original = new AppError('SLOT_UNAVAILABLE', 'Slot taken', 409);
    expect(toAppError(original)).toBe(original);
    expect(original.isConflict).toBe(true);
  });

  it('maps a network TypeError', () => {
    const mapped = toAppError(new TypeError('Failed to fetch'));
    expect(mapped.code).toBe('NETWORK');
    expect(mapped.status).toBe(0);
  });

  it('maps an unknown error without leaking a stack', () => {
    const mapped = toAppError(new Error('boom'));
    expect(mapped.code).toBe('INTERNAL_ERROR');
    expect(errorMessage(mapped)).toBe('boom');
  });

  it('detects auth failures', () => {
    expect(new AppError('UNAUTHORIZED', 'nope', 401).isAuth).toBe(true);
    expect(isAppError(new AppError('X', 'x', 400))).toBe(true);
    expect(isAppError(new Error('x'))).toBe(false);
  });
});
