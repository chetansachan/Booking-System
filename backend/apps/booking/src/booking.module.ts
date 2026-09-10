import { Module, type Provider } from '@nestjs/common';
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
import { BookingController } from './booking.controller';
import { seedResources } from './booking.seed';
import { AvailabilityQueryService } from './availability/availability-query.service';
import { AvailabilityService } from './availability/availability.service';
import { BOOKING_STORE } from './bookings/booking.store';
import { InMemoryBookingStore } from './bookings/in-memory-booking.store';
import { PostgresBookingStore } from './bookings/postgres-booking.store';
import { PostgresPool } from './database/postgres.pool';
import { BOOKING_POLICY, DEFAULT_BOOKING_POLICY } from './bookings/booking.policy';
import { BookingService } from './bookings/booking.service';
import {
  DEFAULT_OUTBOX_OPTIONS,
  OUTBOX_OPTIONS,
  OUTBOX_STORE,
} from './outbox/outbox.types';
import { OutboxPoller } from './outbox/outbox.poller';
import { OutboxRelay } from './outbox/outbox.relay';
import { InMemoryResourceRepository } from './resources/in-memory-resource.repository';
import { RESOURCE_REPOSITORY } from './resources/resource';
import { ResourceService } from './resources/resource.service';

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

const usePostgres = Boolean(process.env.DATABASE_URL);

const storeProviders: Provider[] = usePostgres
  ? [
      PostgresPool,
      {
        provide: BOOKING_STORE,
        useFactory: (database: PostgresPool) => new PostgresBookingStore(database.pool),
        inject: [PostgresPool],
      },
      { provide: OUTBOX_STORE, useExisting: BOOKING_STORE },
    ]
  : [
      InMemoryBookingStore,
      { provide: BOOKING_STORE, useExisting: InMemoryBookingStore },
      { provide: OUTBOX_STORE, useExisting: InMemoryBookingStore },
    ];

@Module({
  controllers: [BookingController],
  providers: [
    { provide: CLOCK, useClass: SystemClock },
    { provide: BOOKING_POLICY, useValue: DEFAULT_BOOKING_POLICY },
    { provide: OUTBOX_OPTIONS, useValue: DEFAULT_OUTBOX_OPTIONS },
    ...storeProviders,
    {
      provide: RESOURCE_REPOSITORY,
      useFactory: () => new InMemoryResourceRepository(seedResources()),
    },
    { provide: EVENT_CLIENT, useFactory: createNotificationClient },
    {
      provide: EVENT_PUBLISHER,
      useFactory: (client: ReturnType<typeof createNotificationClient>) =>
        new RmqEventPublisher(client),
      inject: [EVENT_CLIENT],
    },
    AvailabilityService,
    AvailabilityQueryService,
    BookingService,
    ResourceService,
    OutboxRelay,
    OutboxPoller,
  ],
})
export class BookingModule {}
