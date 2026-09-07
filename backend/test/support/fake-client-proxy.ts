import type { ClientProxy } from '@nestjs/microservices';
import { defer, of, type Observable } from 'rxjs';

export interface RpcCall {
  pattern: string;
  payload: unknown;
}

type Handler = (payload: unknown) => unknown | Promise<unknown>;

/**
 * Minimal stand-in for a Nest ClientProxy. Records calls and returns the
 * configured handler's result as an observable, exactly like an RPC client.
 */
export class FakeClientProxy {
  readonly calls: RpcCall[] = [];

  constructor(private readonly handlers: Record<string, Handler> = {}) {}

  send<TResult>(pattern: string, payload: unknown): Observable<TResult> {
    this.calls.push({ pattern, payload });
    const handler = this.handlers[pattern];
    if (!handler) {
      return defer(() => Promise.reject(new Error(`No fake handler for pattern "${pattern}"`)));
    }
    return defer(async () => (await handler(payload)) as TResult);
  }

  emit(): Observable<unknown> {
    return of(undefined);
  }

  asClientProxy(): ClientProxy {
    return this as unknown as ClientProxy;
  }
}
