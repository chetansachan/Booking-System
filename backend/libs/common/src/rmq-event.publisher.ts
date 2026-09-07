import { Inject, Injectable } from '@nestjs/common';
import type { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import type { EventEnvelope } from '@app/contracts';
import { EVENT_CLIENT, type EventPublisher } from './messaging';

/**
 * RabbitMQ event publisher. Events are emitted to a topic exchange in
 * production; this thin adapter keeps the transport out of domain code.
 */
@Injectable()
export class RmqEventPublisher implements EventPublisher {
  constructor(@Inject(EVENT_CLIENT) private readonly client: ClientProxy) {}

  async publish(event: EventEnvelope<unknown>): Promise<void> {
    await firstValueFrom(this.client.emit(event.type, event));
  }
}
