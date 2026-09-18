import { Controller } from '@nestjs/common';
import { Ctx, EventPattern, Payload, RmqContext } from '@nestjs/microservices';
import { EVENT_TYPES } from '@app/contracts';
import { NotificationConsumer } from './notifications/notification.consumer';

@Controller()
export class NotificationController {
  constructor(private readonly consumer: NotificationConsumer) {}

  @EventPattern(EVENT_TYPES.USER_REGISTERED)
  onUserRegistered(@Payload() payload: unknown, @Ctx() ctx: unknown): Promise<void> {
    return this.dispatch(payload, ctx);
  }

  @EventPattern(EVENT_TYPES.BOOKING_CREATED)
  onBookingCreated(@Payload() payload: unknown, @Ctx() ctx: unknown): Promise<void> {
    return this.dispatch(payload, ctx);
  }

  @EventPattern(EVENT_TYPES.BOOKING_CANCELLED)
  onBookingCancelled(@Payload() payload: unknown, @Ctx() ctx: unknown): Promise<void> {
    return this.dispatch(payload, ctx);
  }

  @EventPattern(EVENT_TYPES.BOOKING_RESCHEDULED)
  onBookingRescheduled(@Payload() payload: unknown, @Ctx() ctx: unknown): Promise<void> {
    return this.dispatch(payload, ctx);
  }

  private async dispatch(payload: unknown, rawContext: unknown): Promise<void> {
    const ctx = rawContext as RmqContext;
    const channel = ctx.getChannelRef();
    const message = ctx.getMessage();
    await this.consumer.consume(payload, {
      ack: () => channel.ack(message),
      nack: (requeue: boolean) => channel.nack(message, false, requeue),
    });
  }
}
