import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ClientProxyFactory, Transport } from '@nestjs/microservices';
import {
  CLOCK,
  EVENT_CLIENT,
  EVENT_PUBLISHER,
  NOTIFICATION_QUEUE,
  NOTIFICATION_QUEUE_OPTIONS,
  RmqEventPublisher,
  SystemClock,
} from '@app/common';
import { AuthRpcController } from './auth.controller';
import { AuthService } from './auth.service';
import { PasswordHasher } from './password/password.hasher';
import { AuthSeeder } from './users/auth.seeder';
import { InMemoryRefreshTokenStore } from './tokens/in-memory-refresh-token.store';
import { AUTH_OPTIONS, DEFAULT_AUTH_OPTIONS, REFRESH_TOKEN_STORE } from './tokens/refresh-token';
import { TokenService } from './tokens/token.service';
import { InMemoryUserRepository } from './users/in-memory-user.repository';
import { USER_REPOSITORY } from './users/user';

function createNotificationClient() {
  return ClientProxyFactory.create({
    transport: Transport.RMQ,
    options: {
      urls: [process.env.RABBITMQ_URL ?? 'amqp://guest:guest@localhost:5672'],
      queue: NOTIFICATION_QUEUE,
      queueOptions: NOTIFICATION_QUEUE_OPTIONS,
    },
  });
}

@Module({
  imports: [
    JwtModule.registerAsync({
      useFactory: () => ({
        privateKey: (process.env.JWT_PRIVATE_KEY ?? '').replace(/\\n/g, '\n'),
        signOptions: { algorithm: 'RS256' },
      }),
    }),
  ],
  controllers: [AuthRpcController],
  providers: [
    { provide: CLOCK, useClass: SystemClock },
    { provide: AUTH_OPTIONS, useValue: DEFAULT_AUTH_OPTIONS },
    { provide: USER_REPOSITORY, useClass: InMemoryUserRepository },
    { provide: REFRESH_TOKEN_STORE, useClass: InMemoryRefreshTokenStore },
    { provide: EVENT_CLIENT, useFactory: createNotificationClient },
    {
      provide: EVENT_PUBLISHER,
      useFactory: (client: ReturnType<typeof createNotificationClient>) =>
        new RmqEventPublisher(client),
      inject: [EVENT_CLIENT],
    },
    AuthService,
    TokenService,
    PasswordHasher,
    AuthSeeder,
  ],
})
export class AuthModule {}
