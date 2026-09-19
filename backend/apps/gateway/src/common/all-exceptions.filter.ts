import {
  Catch,
  HttpException,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import type { Response } from 'express';
import {
  DomainError,
  ERROR_CODES,
  type ErrorCode,
  type DomainErrorPayload,
  isDomainErrorPayload,
} from '@app/contracts';
import { getCorrelationId, type RequestWithCorrelation } from '@app/common';

interface ErrorBody {
  statusCode: number;
  code: ErrorCode | string;
  message: string;
  correlationId: string;
  details?: unknown;
}

/**
 * Single exit point for failures. RPC payloads and domain errors are mapped to
 * proper HTTP semantics; unknown failures never leak stack traces or DB errors.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<RequestWithCorrelation>();
    const correlationId = request.correlationId ?? getCorrelationId() ?? 'unknown';

    const mapped = this.map(exception, correlationId);

    if (mapped.statusCode >= 500) {
      this.logger.error(
        `[${correlationId}] ${request.method} ${request.url} failed: ${
          exception instanceof Error ? exception.stack ?? exception.message : String(exception)
        }`,
      );
    }

    response.status(mapped.statusCode).json(mapped);
  }

  private map(exception: unknown, correlationId: string): ErrorBody {
    if (exception instanceof DomainError) {
      return {
        statusCode: exception.status,
        code: exception.code,
        message: exception.message,
        correlationId,
        ...(exception.details === undefined ? {} : { details: exception.details }),
      };
    }

    if (exception instanceof RpcException) {
      const payload: unknown = exception.getError();
      if (isDomainErrorPayload(payload)) {
        return {
          statusCode: validStatus(payload.status) ?? 502,
          code: payload.code,
          message: payload.message,
          correlationId,
          ...(payload.details === undefined ? {} : { details: payload.details }),
        };
      }
      return {
        statusCode: 502,
        code: ERROR_CODES.BAD_GATEWAY,
        message: 'The upstream service returned an invalid response',
        correlationId,
      };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();
      let message = exception.message;
      let code: string = httpCodeToErrorCode(status);
      let details: unknown;

      if (typeof response === 'string') {
        message = response;
      } else if (typeof response === 'object' && response !== null) {
        const body = response as Record<string, unknown>;
        if (Array.isArray(body.message)) {
          message = body.message.join('; ');
          details = { errors: body.message };
        } else if (typeof body.message === 'string') {
          message = body.message;
        }
        if (typeof body.code === 'string') code = body.code;
        if (body.details !== undefined) details = body.details;
      }

      return {
        statusCode: status,
        code,
        message,
        correlationId,
        ...(details === undefined ? {} : { details }),
      };
    }

    return {
      statusCode: 500,
      code: ERROR_CODES.INTERNAL_ERROR,
      message: 'Internal server error',
      correlationId,
    };
  }
}

function validStatus(value: number): number | null {
  return Number.isInteger(value) && value >= 400 && value <= 599 ? value : null;
}

function httpCodeToErrorCode(status: number): string {
  switch (status) {
    case 400:
      return ERROR_CODES.VALIDATION_FAILED;
    case 401:
      return ERROR_CODES.UNAUTHORIZED;
    case 403:
      return ERROR_CODES.FORBIDDEN;
    case 404:
      return ERROR_CODES.NOT_FOUND;
    case 409:
      return ERROR_CODES.BOOKING_CONFLICT;
    case 422:
      return ERROR_CODES.VALIDATION_FAILED;
    case 502:
      return ERROR_CODES.BAD_GATEWAY;
    case 504:
      return ERROR_CODES.GATEWAY_TIMEOUT;
    default:
      return ERROR_CODES.INTERNAL_ERROR;
  }
}

export type { DomainErrorPayload };
