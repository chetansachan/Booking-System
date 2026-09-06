/**
 * The only contract surface shared between services.
 *
 * Everything here is transport-agnostic: message-pattern names, event names,
 * DTO shapes and error codes. No business logic and no database models.
 */

export const AUTH_PATTERNS = {
  REGISTER: 'auth.register',
  LOGIN: 'auth.login',
  REFRESH: 'auth.refresh',
  LOGOUT: 'auth.logout',
} as const;

export const BOOKING_PATTERNS = {
  LIST_RESOURCES: 'resources.list',
  LIST_ALL_RESOURCES: 'resources.listAll',
  CREATE_RESOURCE: 'resources.create',
  UPDATE_RESOURCE: 'resources.update',
  DEACTIVATE_RESOURCE: 'resources.deactivate',
  GET_AVAILABILITY: 'availability.get',
  CREATE: 'bookings.create',
  CANCEL: 'bookings.cancel',
  RESCHEDULE: 'bookings.reschedule',
  LIST_MINE: 'bookings.listMine',
  LIST_ALL: 'bookings.listAll',
} as const;

export const EVENT_TYPES = {
  USER_REGISTERED: 'user.registered',
  BOOKING_CREATED: 'booking.created',
  BOOKING_CANCELLED: 'booking.cancelled',
  BOOKING_RESCHEDULED: 'booking.rescheduled',
} as const;

export type AuthPattern = (typeof AUTH_PATTERNS)[keyof typeof AUTH_PATTERNS];
export type BookingPattern = (typeof BOOKING_PATTERNS)[keyof typeof BOOKING_PATTERNS];
export type EventType = (typeof EVENT_TYPES)[keyof typeof EVENT_TYPES];

export * from './auth.constants';
export * from './dto';
export * from './errors';
export * from './events';
