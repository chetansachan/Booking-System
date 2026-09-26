export type UserRole = 'USER' | 'ADMIN';
export type ResourceType = 'DOCTOR' | 'ROOM' | 'STYLIST';
export type BookingStatus = 'CONFIRMED' | 'CANCELLED' | 'COMPLETED';

export interface SessionUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  accessTokenExpiresIn: number;
  refreshTokenExpiresAt: string;
}

export interface AuthResponse {
  user: SessionUser;
  tokens: AuthTokens;
}

export interface AvailabilityRule {
  dayOfWeek: number;
  start: string;
  end: string;
}

export interface Resource {
  id: string;
  name: string;
  type: ResourceType;
  timezone: string;
  slotMinutes: number;
  maxBookingMinutes: number;
  active: boolean;
  availabilityRules: AvailabilityRule[];
}

export interface Slot {
  startAt: string;
  endAt: string;
  available: boolean;
}

export interface Availability {
  resourceId: string;
  date: string;
  timezone: string;
  slotMinutes: number;
  slots: Slot[];
}

export interface Booking {
  id: string;
  userId: string;
  userEmail: string;
  resourceId: string;
  resourceName: string;
  startAt: string;
  endAt: string;
  status: BookingStatus;
  createdAt: string;
  cancelledAt: string | null;
  cancelReason: string | null;
}

export interface CreateResourceInput {
  name: string;
  type: ResourceType;
  timezone: string;
  slotMinutes: number;
  maxBookingMinutes: number;
  availabilityRules: AvailabilityRule[];
}

export type UpdateResourceInput = Partial<CreateResourceInput> & { active?: boolean };

export interface CreateBookingInput {
  resourceId: string;
  startAt: string;
  endAt: string;
}
