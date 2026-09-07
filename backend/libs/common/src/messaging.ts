import type { EventEnvelope } from '@app/contracts';

export const EVENT_PUBLISHER = Symbol('EVENT_PUBLISHER');
export const EVENT_CLIENT = Symbol('EVENT_CLIENT');
export const NOTIFICATION_QUEUE = 'notification_queue';

/**
 * Must match the queue declared by the notification service. A mismatch makes
 * RabbitMQ reject the declaration with PRECONDITION_FAILED.
 */
export const NOTIFICATION_QUEUE_OPTIONS = {
  durable: true,
  arguments: {
    'x-dead-letter-exchange': 'booking.dlx',
    'x-dead-letter-routing-key': 'notification.retry',
  },
};

/**
 * Publishes a fully-formed event envelope. Implementations may be a RabbitMQ
 * client, an in-memory recorder (tests) or a transactional-outbox relay.
 */
export interface EventPublisher {
  publish(event: EventEnvelope<unknown>): Promise<void>;
}
