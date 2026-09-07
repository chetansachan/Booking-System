import type { ArgumentsHost } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { DomainError, ERROR_CODES } from '@app/contracts';
import { DomainRpcExceptionFilter } from './domain-rpc.filter';

describe('DomainRpcExceptionFilter', () => {
  it('serializes a DomainError into an RpcException payload', () => {
    const filter = new DomainRpcExceptionFilter();
    const error = new DomainError(ERROR_CODES.BOOKING_CONFLICT, 'Slot taken', 409, {
      slot: '09:00',
    });

    try {
      filter.catch(error, {} as ArgumentsHost);
      throw new Error('expected the filter to throw');
    } catch (caught) {
      expect(caught).toBeInstanceOf(RpcException);
      expect((caught as RpcException).getError()).toEqual({
        code: ERROR_CODES.BOOKING_CONFLICT,
        message: 'Slot taken',
        status: 409,
        details: { slot: '09:00' },
      });
    }
  });
});
