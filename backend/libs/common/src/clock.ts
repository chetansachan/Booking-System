export const CLOCK = Symbol('CLOCK');

export interface Clock {
  now(): Date;
}

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}

/**
 * Deterministic clock for tests and for reproducible demo data.
 */
export class FixedClock implements Clock {
  private current: Date;

  constructor(initial: Date | string) {
    this.current = initial instanceof Date ? new Date(initial.getTime()) : new Date(initial);
  }

  now(): Date {
    return new Date(this.current.getTime());
  }

  set(value: Date | string): void {
    this.current = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  }

  advanceMs(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}
