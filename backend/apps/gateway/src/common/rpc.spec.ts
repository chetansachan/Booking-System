import { GatewayTimeoutException } from '@nestjs/common';
import type { ClientProxy } from '@nestjs/microservices';
import { NEVER, of, throwError } from 'rxjs';
import { callRpc } from './rpc';

describe('callRpc', () => {
  it('resolves the first RPC response', async () => {
    const send = jest.fn().mockReturnValue(of({ id: 'booking-1' }));
    const client = { send } as unknown as ClientProxy;

    await expect(callRpc(client, 'bookings.create', { a: 1 })).resolves.toEqual({
      id: 'booking-1',
    });
    expect(send).toHaveBeenCalledWith('bookings.create', { a: 1 });
  });

  it('propagates RPC errors unchanged', async () => {
    const error = new Error('domain failure');
    const client = {
      send: jest.fn().mockReturnValue(throwError(() => error)),
    } as unknown as ClientProxy;

    await expect(callRpc(client, 'bookings.create', {})).rejects.toBe(error);
  });

  it('converts a timeout into a 504 gateway timeout', async () => {
    const client = { send: jest.fn().mockReturnValue(NEVER) } as unknown as ClientProxy;

    await expect(callRpc(client, 'bookings.create', {}, 20)).rejects.toBeInstanceOf(
      GatewayTimeoutException,
    );
  });
});
