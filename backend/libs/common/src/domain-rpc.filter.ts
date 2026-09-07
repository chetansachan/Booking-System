import { Catch, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { DomainError } from '@app/contracts';

/**
 * Microservice-side filter: converts a DomainError into a serializable
 * RpcException payload so the gateway can restore the HTTP semantics.
 *
 * Without this, Nest's default serializer drops `code` and `status` and the
 * gateway can only render a generic 500.
 */
@Catch(DomainError)
export class DomainRpcExceptionFilter implements ExceptionFilter<DomainError> {
  catch(exception: DomainError, _host: ArgumentsHost): never {
    throw new RpcException(exception.toPayload());
  }
}
