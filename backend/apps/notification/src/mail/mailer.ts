export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** The event id, also used as a Message-ID for traceability. */
  messageId: string;
}

export const MAILER = Symbol('MAILER');

export interface Mailer {
  send(message: MailMessage): Promise<void>;
}
