import { GatewayTimeoutException } from '@nestjs/common';
import type { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom, timeout, TimeoutError } from 'rxjs';

export const RPC_TIMEOUT_MS = 5_000;

/**
 * Every gateway -> service call is bounded. A dead service becomes a clean 504
 * instead of a request that hangs until the client gives up.
 */
export async function callRpc<TResult>(
  client: ClientProxy,
  pattern: string,
  payload: unknown,
  timeoutMs: number = RPC_TIMEOUT_MS,
): Promise<TResult> {
  try {
    return await firstValueFrom(
      client.send<TResult>(pattern, payload).pipe(timeout({ each: timeoutMs })),
    );
  } catch (error) {
    if (error instanceof TimeoutError) {
      throw new GatewayTimeoutException(
        `The booking platform did not respond within ${timeoutMs}ms`,
      );
    }
    throw error;
  }
}
