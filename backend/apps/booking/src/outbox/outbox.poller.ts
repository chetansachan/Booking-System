import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { OutboxRelay } from './outbox.relay';

/**
 * Simple in-process poller. In a multi-instance deployment this is replaced by
 * a leader-elected worker (or a transactional LISTEN/NOTIFY trigger); the
 * outbox claim itself is already safe across instances.
 */
@Injectable()
export class OutboxPoller implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxPoller.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(private readonly relay: OutboxRelay) {}

  onModuleInit(): void {
    const intervalMs = Number(process.env.OUTBOX_POLL_MS ?? 1000);
    if (!Number.isFinite(intervalMs) || intervalMs <= 0) return;
    this.timer = setInterval(() => void this.tick(), intervalMs);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const result = await this.relay.runOnce();
      if (result.published || result.retried || result.deadLettered) {
        this.logger.debug(
          `outbox published=${result.published} retried=${result.retried} dead=${result.deadLettered}`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Outbox relay failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      this.running = false;
    }
  }
}
