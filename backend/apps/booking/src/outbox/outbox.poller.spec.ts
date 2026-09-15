import { Logger } from '@nestjs/common';
import { OutboxPoller } from './outbox.poller';
import type { OutboxRelay } from './outbox.relay';

describe('OutboxPoller', () => {
  const originalInterval = process.env.OUTBOX_POLL_MS;

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    if (originalInterval === undefined) delete process.env.OUTBOX_POLL_MS;
    else process.env.OUTBOX_POLL_MS = originalInterval;
  });

  it('does not start a timer when polling is disabled', () => {
    process.env.OUTBOX_POLL_MS = '0';
    const relay = { runOnce: jest.fn() } as unknown as OutboxRelay;
    const poller = new OutboxPoller(relay);

    poller.onModuleInit();
    poller.onModuleDestroy();

    expect(relay.runOnce).not.toHaveBeenCalled();
  });

  it('runs a single tick and records the result', async () => {
    const runOnce = jest.fn().mockResolvedValue({ published: 1, retried: 0, deadLettered: 0 });
    const poller = new OutboxPoller({ runOnce } as unknown as OutboxRelay);

    await poller.tick();

    expect(runOnce).toHaveBeenCalledTimes(1);
  });

  it('swallows relay failures so the poller keeps running', async () => {
    const runOnce = jest.fn().mockRejectedValue(new Error('broker down'));
    const poller = new OutboxPoller({ runOnce } as unknown as OutboxRelay);

    await expect(poller.tick()).resolves.toBeUndefined();

    await poller.tick();
    expect(runOnce).toHaveBeenCalledTimes(2);
  });
});
