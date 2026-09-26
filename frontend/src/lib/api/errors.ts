export type AppErrorCode =
  | 'NETWORK'
  | 'VALIDATION_FAILED'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'BOOKING_CONFLICT'
  | 'SLOT_UNAVAILABLE'
  | 'INVALID_BOOKING_STATUS'
  | 'CANCELLATION_CUTOFF_PASSED'
  | 'RESOURCE_INACTIVE'
  | 'EMAIL_ALREADY_REGISTERED'
  | 'INVALID_CREDENTIALS'
  | 'WEAK_PASSWORD'
  | 'INVALID_REFRESH_TOKEN'
  | 'REFRESH_TOKEN_REUSED'
  | 'REFRESH_TOKEN_RACE'
  | 'BAD_GATEWAY'
  | 'GATEWAY_TIMEOUT'
  | 'INTERNAL_ERROR'
  | string;

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly status: number;
  readonly details?: unknown;

  constructor(code: AppErrorCode, message: string, status = 0, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.details = details;
  }

  get isConflict(): boolean {
    return this.code === 'BOOKING_CONFLICT' || this.code === 'SLOT_UNAVAILABLE';
  }

  get isAuth(): boolean {
    return this.code === 'UNAUTHORIZED' || this.status === 401;
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

export function toAppError(value: unknown): AppError {
  if (value instanceof AppError) return value;
  if (value instanceof DOMException && value.name === 'AbortError') {
    return new AppError('NETWORK', 'The request timed out. Please try again.', 0);
  }
  if (value instanceof TypeError) {
    return new AppError('NETWORK', 'Cannot reach the booking service right now.', 0);
  }
  if (value instanceof Error) return new AppError('INTERNAL_ERROR', value.message, 500);
  return new AppError('INTERNAL_ERROR', 'Something went wrong.', 500);
}

export function errorMessage(value: unknown): string {
  return toAppError(value).message;
}
