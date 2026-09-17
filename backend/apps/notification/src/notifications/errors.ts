export class PoisonMessageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PoisonMessageError';
    Object.setPrototypeOf(this, PoisonMessageError.prototype);
  }
}

export class RetryableNotificationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RetryableNotificationError';
    Object.setPrototypeOf(this, RetryableNotificationError.prototype);
  }
}

export class NotificationExhaustedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotificationExhaustedError';
    Object.setPrototypeOf(this, NotificationExhaustedError.prototype);
  }
}
