export type UserRole = 'USER' | 'ADMIN';

export type ResourceType = 'DOCTOR' | 'ROOM' | 'STYLIST';

export type BookingStatus = 'CONFIRMED' | 'CANCELLED' | 'COMPLETED';

export interface UserDto {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  createdAt: string;
}

export interface AuthTokensDto {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  /** Access-token lifetime in seconds. */
  accessTokenExpiresIn: number;
  refreshTokenExpiresAt: string;
}

export interface AuthResultDto {
  user: UserDto;
  tokens: AuthTokensDto;
}

export interface RegisterRequest {
  email: string;
  password: string;
  displayName?: string;
  correlationId?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
  correlationId?: string;
}

export interface RefreshRequest {
  refreshToken: string;
  correlationId?: string;
}

export interface LogoutRequest {
  refreshToken: string;
  correlationId?: string;
}

export interface AuthJwtPayload {
  sub: string;
  email: string;
  role: UserRole;
  typ: 'access';
  displayName?: string;
  jti?: string;
  iat?: number;
  exp?: number;
}

export interface AvailabilityRuleDto {
  /** ISO weekday: 1 = Monday ... 7 = Sunday. */
  dayOfWeek: number;
  /** Local wall-clock time in the resource timezone, HH:mm. */
  start: string;
  /** Local wall-clock time in the resource timezone, HH:mm. */
  end: string;
}

export interface ResourceDto {
  id: string;
  name: string;
  type: ResourceType;
  /** IANA timezone, e.g. Asia/Kolkata. */
  timezone: string;
  slotMinutes: number;
  maxBookingMinutes: number;
  active: boolean;
  availabilityRules: AvailabilityRuleDto[];
}

export interface CreateResourceRequest {
  name: string;
  type: ResourceType;
  timezone: string;
  slotMinutes: number;
  maxBookingMinutes: number;
  availabilityRules: AvailabilityRuleDto[];
}

export interface UpdateResourceRequest {
  resourceId: string;
  name?: string;
  type?: ResourceType;
  timezone?: string;
  slotMinutes?: number;
  maxBookingMinutes?: number;
  active?: boolean;
  availabilityRules?: AvailabilityRuleDto[];
  correlationId?: string;
}

export interface DeactivateResourceRequest {
  resourceId: string;
  correlationId?: string;
}

export interface AdminListBookingsRequest {
  role: UserRole;
  correlationId?: string;
}

export interface SlotDto {
  startAt: string;
  endAt: string;
  available: boolean;
}

export interface AvailabilityResponseDto {
  resourceId: string;
  date: string;
  timezone: string;
  slotMinutes: number;
  slots: SlotDto[];
}

export interface BookingDto {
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

export interface CreateBookingRequest {
  resourceId: string;
  startAt: string;
  endAt: string;
  userId: string;
  userEmail: string;
  idempotencyKey?: string;
  correlationId?: string;
}

export interface RescheduleBookingRequest {
  bookingId: string;
  startAt: string;
  endAt: string;
  userId: string;
  role: UserRole;
  correlationId?: string;
}

export interface CancelBookingRequest {
  bookingId: string;
  userId: string;
  role: UserRole;
  reason?: string;
  correlationId?: string;
}

export interface ListBookingsRequest {
  userId: string;
  correlationId?: string;
}

export interface GetAvailabilityRequest {
  resourceId: string;
  /** Calendar date in the resource timezone, YYYY-MM-DD. */
  date: string;
  correlationId?: string;
}

export interface ListResourcesRequest {
  correlationId?: string;
}
