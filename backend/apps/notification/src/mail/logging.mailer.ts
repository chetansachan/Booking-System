import { Injectable, Logger } from '@nestjs/common';
import type { Mailer, MailMessage } from './mailer';

/** Development mailer: writes the message to the log instead of SMTP. */
@Injectable()
export class LoggingMailer implements Mailer {
  private readonly logger = new Logger(LoggingMailer.name);

  async send(message: MailMessage): Promise<void> {
    this.logger.log(`[mail] to=${message.to} subject="${message.subject}" id=${message.messageId}`);
  }
}
