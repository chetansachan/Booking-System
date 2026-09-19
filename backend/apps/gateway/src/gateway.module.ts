import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ClientProxyFactory, Transport } from '@nestjs/microservices';
import { AdminController } from './admin/admin.controller';
import { AuthController } from './auth/auth.controller';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { JWT_PUBLIC_KEY } from './auth/jwt.constants';
import { RolesGuard } from './auth/roles.guard';
import { BookingsController } from './bookings/bookings.controller';
import { AUTH_SERVICE, BOOKING_SERVICE } from './common/clients';
import { AllExceptionsFilter } from './common/all-exceptions.filter';
import { HealthController } from './health/health.controller';
import { ResourcesController } from './resources/resources.controller';

function createRmqClient(queue: string) {
  return ClientProxyFactory.create({
    transport: Transport.RMQ,
    options: {
      urls: [process.env.RABBITMQ_URL ?? 'amqp://guest:guest@localhost:5672'],
      queue,
      queueOptions: { durable: true },
    },
  });
}

@Module({
  controllers: [
    AuthController,
    BookingsController,
    ResourcesController,
    AdminController,
    HealthController,
  ],
  providers: [
    JwtService,
    {
      provide: JWT_PUBLIC_KEY,
      useFactory: () => (process.env.JWT_PUBLIC_KEY ?? '').replace(/\\n/g, '\n'),
    },
    { provide: AUTH_SERVICE, useFactory: () => createRmqClient('auth_queue') },
    { provide: BOOKING_SERVICE, useFactory: () => createRmqClient('booking_queue') },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class GatewayModule {}
