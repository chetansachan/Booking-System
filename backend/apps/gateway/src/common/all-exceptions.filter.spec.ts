import {
  BadRequestException,
  Logger,
  UnauthorizedException,
  type ArgumentsHost,
} from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { DomainError, ERROR_CODES } from '@app/contracts';
import { runWithCorrelationId } from '@app/common';
import { AllExceptionsFilter } from './all-exceptions.filter';

interface Captured {
  host: ArgumentsHost;
  status: jest.Mock;
  json: jest.Mock;
}

function capture(correlationId?: string): Captured {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const request = { headers: {}, method: 'POST', url: '/bookings', correlationId };
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => request,
    }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
}

describe('AllExceptionsFilter', () => {
  let filter: AllExceptionsFilter;

  beforeEach(() => {
    filter = new AllExceptionsFilter();
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  it('maps a DomainError to its HTTP status and code', () => {
    const captured = capture('corr-1');

    filter.catch(
      new DomainError(ERROR_CODES.BOOKING_CONFLICT, 'Slot taken', 409, { slot: '09:00' }),
      captured.host,
    );

    expect(captured.status).toHaveBeenCalledWith(409);
    expect(captured.json).toHaveBeenCalledWith({
      statusCode: 409,
      code: ERROR_CODES.BOOKING_CONFLICT,
      message: 'Slot taken',
      correlationId: 'corr-1',
      details: { slot: '09:00' },
    });
  });

  it('restores an RPC domain payload from the microservice', () => {
    const captured = capture('corr-2');
    const exception = new RpcException({
      code: ERROR_CODES.SLOT_UNAVAILABLE,
      message: 'Range unavailable',
      status: 409,
    });

    filter.catch(exception, captured.host);

    expect(captured.status).toHaveBeenCalledWith(409);
    expect(captured.json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: ERROR_CODES.SLOT_UNAVAILABLE,
        message: 'Range unavailable',
        correlationId: 'corr-2',
      }),
    );
  });

  it('turns an unparseable RPC failure into 502', () => {
    const captured = capture('corr-3');

    filter.catch(new RpcException('socket closed'), captured.host);

    expect(captured.status).toHaveBeenCalledWith(502);
    expect(captured.json).toHaveBeenCalledWith(
      expect.objectContaining({ code: ERROR_CODES.BAD_GATEWAY }),
    );
  });

  it('normalizes validation errors into one message and details', () => {
    const captured = capture('corr-4');

    filter.catch(new BadRequestException(['email must be an email', 'password too short']), captured.host);

    expect(captured.status).toHaveBeenCalledWith(400);
    const body = captured.json.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(body.code).toBe(ERROR_CODES.VALIDATION_FAILED);
    expect(body.message).toBe('email must be an email; password too short');
    expect(body.details).toEqual({
      errors: ['email must be an email', 'password too short'],
    });
  });

  it('maps HttpException status to a stable code', () => {
    const captured = capture('corr-5');

    filter.catch(new UnauthorizedException('Invalid token'), captured.host);

    const body = captured.json.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(captured.status).toHaveBeenCalledWith(401);
    expect(body.code).toBe(ERROR_CODES.UNAUTHORIZED);
    expect(body.message).toBe('Invalid token');
  });

  it('never leaks internal error details', () => {
    const captured = capture('corr-6');

    filter.catch(new Error('password=hunter2 connection refused'), captured.host);

    expect(captured.status).toHaveBeenCalledWith(500);
    expect(captured.json).toHaveBeenCalledWith({
      statusCode: 500,
      code: ERROR_CODES.INTERNAL_ERROR,
      message: 'Internal server error',
      correlationId: 'corr-6',
    });
  });

  it('falls back to the async-local correlation id', () => {
    const captured = capture(undefined);

    runWithCorrelationId('als-corr', () => {
      filter.catch(new UnauthorizedException(), captured.host);
    });

    expect(captured.json).toHaveBeenCalledWith(
      expect.objectContaining({ correlationId: 'als-corr' }),
    );
  });
});
