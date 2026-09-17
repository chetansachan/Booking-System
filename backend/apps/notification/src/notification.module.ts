import { Module } from '@nestjs/common';
import { CLOCK, SystemClock } from '@app/common';
import { LoggingMailer } from './mail/logging.mailer';
import { MAILER } from './mail/mailer';
import { EMAIL_RENDERER, TemplateEmailRenderer } from './mail/template-email.renderer';
import { NotificationController } from './notification.controller';
import { DEAD_LETTER_SINK, InMemoryDeadLetterSink } from './notifications/dead-letter.sink';
import { InMemoryNotificationStore } from './notifications/in-memory-notification.store';
import { NotificationConsumer } from './notifications/notification.consumer';
import { NotificationHandler } from './notifications/notification.handler';
import {
  DEFAULT_NOTIFICATION_OPTIONS,
  NOTIFICATION_OPTIONS,
  NOTIFICATION_STORE,
} from './notifications/notification.store';

@Module({
  controllers: [NotificationController],
  providers: [
    { provide: CLOCK, useClass: SystemClock },
    { provide: NOTIFICATION_OPTIONS, useValue: DEFAULT_NOTIFICATION_OPTIONS },
    { provide: NOTIFICATION_STORE, useClass: InMemoryNotificationStore },
    { provide: MAILER, useClass: LoggingMailer },
    { provide: EMAIL_RENDERER, useClass: TemplateEmailRenderer },
    { provide: DEAD_LETTER_SINK, useClass: InMemoryDeadLetterSink },
    NotificationHandler,
    NotificationConsumer,
  ],
})
export class NotificationModule {}
