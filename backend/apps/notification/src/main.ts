import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Transport, type MicroserviceOptions } from '@nestjs/microservices';
import { NOTIFICATION_QUEUE, NOTIFICATION_QUEUE_OPTIONS } from '@app/common';
import { NotificationModule } from './notification.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.createMicroservice<MicroserviceOptions>(NotificationModule, {
    transport: Transport.RMQ,
    options: {
      urls: [process.env.RABBITMQ_URL ?? 'amqp://guest:guest@localhost:5672'],
      queue: NOTIFICATION_QUEUE,
      noAck: false,
      persistent: true,
      prefetchCount: 10,
      queueOptions: NOTIFICATION_QUEUE_OPTIONS,
    },
  });
  app.enableShutdownHooks();
  await app.listen();
}

void bootstrap();
