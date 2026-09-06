export const ERROR_CODES = {
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  NOT_FOUND: 'NOT_FOUND',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  BAD_GATEWAY: 'BAD_GATEWAY',
  GATEWAY_TIMEOUT: 'GATEWAY_TIMEOUT',
  BOOKING_CONFLICT: 'BOOKING_CONFLICT',
  SLOT_UNAVAILABLE: 'SLOT_UNAVAILABLE',
  INVALID_BOOKING_STATUS: 'INVALID_BOOKING_STATUS',
  CANCELLATION_CUTOFF_PASSED: 'CANCELLATION_CUTOFF_PASSED',
  RESOURCE_INACTIVE: 'RESOURCE_INACTIVE',
  EMAIL_ALREADY_REGISTERED: 'EMAIL_ALREADY_REGISTERED',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  WEAK_PASSWORD: 'WEAK_PASSWORD',
  INVALID_REFRESH_TOKEN: 'INVALID_REFRESH_TOKEN',
  REFRESH_TOKEN_REUSED: 'REFRESH_TOKEN_REUSED',
  REFRESH_TOKEN_RACE: 'REFRESH_TOKEN_RACE',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export interface DomainErrorPayload {
  code: ErrorCode;
  message: string;
  status: number;
  details?: unknown;
}

/**
 * A business failure that is safe to expose to the caller.
 *
 * `status` is the HTTP status the gateway should render. Services never throw
 * raw HTTP exceptions: staying transport-agnostic keeps them testable without
 * an HTTP context.
 */
export class DomainError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: unknown;

  constructor(code: ErrorCode, message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.status = status;
    this.details = details;
    Object.setPrototypeOf(this, DomainError.prototype);
  }

  toPayload(): DomainErrorPayload {
    return {
      code: this.code,
      message: this.message,
      status: this.status,
      ...(this.details === undefined ? {} : { details: this.details }),
    };
  }

  static validation(message: string, details?: unknown): DomainError {
    return new DomainError(ERROR_CODES.VALIDATION_FAILED, message, 422, details);
  }

  static notFound(message: string): DomainError {
    return new DomainError(ERROR_CODES.NOT_FOUND, message, 404);
  }

  static forbidden(message: string): DomainError {
    return new DomainError(ERROR_CODES.FORBIDDEN, message, 403);
  }
}

export function isDomainErrorPayload(value: unknown): value is DomainErrorPayload {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<DomainErrorPayload>;
  return (
    typeof candidate.code === 'string' &&
    typeof candidate.message === 'string' &&
    typeof candidate.status === 'number'
  );
}
