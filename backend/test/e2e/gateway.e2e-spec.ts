import { ValidationPipe, Logger, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import {
  AUTH_PATTERNS,
  BOOKING_PATTERNS,
  ERROR_CODES,
  EVENT_TYPES,
  type AuthResultDto,
  type BookingDto,
  type ResourceDto,
} from '@app/contracts';
import { correlationMiddleware } from '@app/common';
import { GatewayModule } from '../../apps/gateway/src/gateway.module';
import { AUTH_SERVICE, BOOKING_SERVICE } from '../../apps/gateway/src/common/clients';
import { JWT_PUBLIC_KEY } from '../../apps/gateway/src/auth/jwt.constants';
import { FakeClientProxy } from '../support/fake-client-proxy';
import { TEST_PUBLIC_KEY, signAccessToken, signExpiredAccessToken } from '../support/keys';
import { RESOURCE_ID, SLOT_0900 } from '../support/fixtures';

const BOOKING: BookingDto = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  userId: 'user-1',
  userEmail: 'user@example.com',
  resourceId: RESOURCE_ID,
  resourceName: 'Dr. Meera Nair',
  startAt: SLOT_0900.startAt,
  endAt: SLOT_0900.endAt,
  status: 'CONFIRMED',
  createdAt: '2026-11-01T00:00:00.000Z',
  cancelledAt: null,
  cancelReason: null,
};

const AUTH_RESULT: AuthResultDto = {
  user: {
    id: 'user-1',
    email: 'user@example.com',
    displayName: 'Chetan',
    role: 'USER',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  tokens: {
    accessToken: 'access',
    refreshToken: 'refresh-token-value-long-enough',
    tokenType: 'Bearer',
    accessTokenExpiresIn: 900,
    refreshTokenExpiresAt: '2026-12-01T00:00:00.000Z',
  },
};

const RESOURCE: ResourceDto = {
  id: RESOURCE_ID,
  name: 'Dr. Meera Nair',
  type: 'DOCTOR',
  timezone: 'Asia/Kolkata',
  slotMinutes: 30,
  maxBookingMinutes: 120,
  active: true,
  availabilityRules: [{ dayOfWeek: 1, start: '09:00', end: '11:00' }],
};

describe('Gateway (HTTP e2e)', () => {
  let app: INestApplication;
  let authClient: FakeClientProxy;
  let bookingClient: FakeClientProxy;
  let authHandlers: Record<string, (payload: unknown) => unknown>;
  let bookingHandlers: Record<string, (payload: unknown) => unknown>;
  let userToken: string;
  let adminToken: string;

  beforeAll(async () => {
    authHandlers = {
      [AUTH_PATTERNS.REGISTER]: () => AUTH_RESULT,
      [AUTH_PATTERNS.LOGIN]: () => AUTH_RESULT,
      [AUTH_PATTERNS.REFRESH]: () => AUTH_RESULT.tokens,
      [AUTH_PATTERNS.LOGOUT]: () => undefined,
    };
    bookingHandlers = {
      [BOOKING_PATTERNS.CREATE]: () => BOOKING,
      [BOOKING_PATTERNS.LIST_MINE]: () => [BOOKING],
      [BOOKING_PATTERNS.LIST_RESOURCES]: () => [RESOURCE],
      [BOOKING_PATTERNS.GET_AVAILABILITY]: () => ({
        resourceId: RESOURCE_ID,
        date: '2026-11-02',
        timezone: 'Asia/Kolkata',
        slotMinutes: 30,
        slots: [{ ...SLOT_0900, available: true }],
      }),
      [BOOKING_PATTERNS.CREATE_RESOURCE]: () => RESOURCE,
      [BOOKING_PATTERNS.UPDATE_RESOURCE]: () => ({ ...RESOURCE, name: 'Updated Room' }),
      [BOOKING_PATTERNS.DEACTIVATE_RESOURCE]: () => ({ ...RESOURCE, active: false }),
      [BOOKING_PATTERNS.LIST_ALL_RESOURCES]: () => [RESOURCE],
      [BOOKING_PATTERNS.LIST_ALL]: () => [BOOKING],
      [BOOKING_PATTERNS.CANCEL]: () => ({ ...BOOKING, status: 'CANCELLED' }),
      [BOOKING_PATTERNS.RESCHEDULE]: () => BOOKING,
    };
    authClient = new FakeClientProxy(authHandlers);
    bookingClient = new FakeClientProxy(bookingHandlers);

    const moduleRef = await Test.createTestingModule({ imports: [GatewayModule] })
      .overrideProvider(AUTH_SERVICE)
      .useValue(authClient.asClientProxy())
      .overrideProvider(BOOKING_SERVICE)
      .useValue(bookingClient.asClientProxy())
      .overrideProvider(JWT_PUBLIC_KEY)
      .useValue(TEST_PUBLIC_KEY)
      .compile();

    app = moduleRef.createNestApplication();
    app.use(correlationMiddleware);
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();

    userToken = signAccessToken();
    adminToken = signAccessToken({ sub: 'admin-1', email: 'admin@example.com', role: 'ADMIN' });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    authClient.calls.length = 0;
    bookingClient.calls.length = 0;
  });

  function postBooking(token: string | null = userToken) {
    const call = request(app.getHttpServer()).post('/bookings');
    if (token) call.set('Authorization', `Bearer ${token}`);
    return call.send({ resourceId: RESOURCE_ID, startAt: SLOT_0900.startAt, endAt: SLOT_0900.endAt });
  }

  it('registers without a token and forwards the correlation id', async () => {
    const response = await request(app.getHttpServer())
      .post('/auth/register')
      .set('x-correlation-id', 'corr-register')
      .send({ email: 'user@example.com', password: 'long-enough-password', displayName: 'Chetan' })
      .expect(201);

    expect(response.body.user.email).toBe('user@example.com');
    expect(response.headers['x-correlation-id']).toBe('corr-register');
    const cookies = response.headers['set-cookie'] as unknown as string[];
    expect(cookies?.some((cookie) => cookie.startsWith('bp_refresh='))).toBe(true);
    expect(cookies?.some((cookie) => cookie.includes('HttpOnly'))).toBe(true);
    expect(authClient.calls[0]?.pattern).toBe(AUTH_PATTERNS.REGISTER);
    expect(authClient.calls[0]?.payload).toMatchObject({
      email: 'user@example.com',
      correlationId: 'corr-register',
    });
  });

  it('rejects a protected route without a token', async () => {
    const response = await postBooking(null).expect(401);

    expect(response.body).toMatchObject({
      statusCode: 401,
      code: ERROR_CODES.UNAUTHORIZED,
    });
    expect(response.body.correlationId).toEqual(expect.any(String));
    expect(bookingClient.calls).toHaveLength(0);
  });

  it('rejects an expired token', async () => {
    await postBooking(signExpiredAccessToken()).expect(401);
    expect(bookingClient.calls).toHaveLength(0);
  });

  it('creates a booking with identity taken from the token', async () => {
    const response = await postBooking().expect(201);

    expect(response.body.id).toBe(BOOKING.id);
    const payload = bookingClient.calls[0]?.payload;
    expect(payload).toMatchObject({
      resourceId: RESOURCE_ID,
      userId: 'user-1',
      userEmail: 'user@example.com',
      startAt: SLOT_0900.startAt,
    });
    expect(payload).toHaveProperty('correlationId');
  });

  it('forwards the Idempotency-Key header', async () => {
    await request(app.getHttpServer())
      .post('/bookings')
      .set('Authorization', `Bearer ${userToken}`)
      .set('Idempotency-Key', 'retry-123')
      .send({ resourceId: RESOURCE_ID, startAt: SLOT_0900.startAt, endAt: SLOT_0900.endAt })
      .expect(201);

    expect(bookingClient.calls[0]?.payload).toMatchObject({ idempotencyKey: 'retry-123' });
  });

  it('rejects a client-supplied userId instead of trusting it', async () => {
    const response = await request(app.getHttpServer())
      .post('/bookings')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        resourceId: RESOURCE_ID,
        startAt: SLOT_0900.startAt,
        endAt: SLOT_0900.endAt,
        userId: 'attacker',
      })
      .expect(400);

    expect(response.body.code).toBe(ERROR_CODES.VALIDATION_FAILED);
    expect(bookingClient.calls).toHaveLength(0);
  });

  it('maps an RPC conflict to 409', async () => {
    const { RpcException } = await import('@nestjs/microservices');
    bookingHandlers[BOOKING_PATTERNS.CREATE] = () => {
      throw new RpcException({
        code: ERROR_CODES.BOOKING_CONFLICT,
        message: 'That time was just booked',
        status: 409,
      });
    };

    const response = await postBooking().expect(409);

    expect(response.body).toMatchObject({
      statusCode: 409,
      code: ERROR_CODES.BOOKING_CONFLICT,
      message: 'That time was just booked',
    });
    bookingHandlers[BOOKING_PATTERNS.CREATE] = () => BOOKING;
  });

  it('returns the caller bookings', async () => {
    const response = await request(app.getHttpServer())
      .get('/bookings/me')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200);

    expect(response.body).toHaveLength(1);
    expect(bookingClient.calls[0]?.payload).toMatchObject({ userId: 'user-1' });
  });

  it('lists active resources without authentication', async () => {
    const response = await request(app.getHttpServer()).get('/resources').expect(200);

    expect(response.body).toEqual([RESOURCE]);
    expect(bookingClient.calls[0]?.pattern).toBe(BOOKING_PATTERNS.LIST_RESOURCES);
  });

  it('forwards availability queries without authentication and validates the date', async () => {
    await request(app.getHttpServer())
      .get(`/resources/${RESOURCE_ID}/availability?date=2026-11-02`)
      .expect(200);

    expect(bookingClient.calls[0]?.payload).toMatchObject({
      resourceId: RESOURCE_ID,
      date: '2026-11-02',
    });

    const invalid = await request(app.getHttpServer())
      .get(`/resources/${RESOURCE_ID}/availability?date=02-11-2026`)
      .expect(400);
    expect(invalid.body.code).toBe(ERROR_CODES.VALIDATION_FAILED);
  });

  it('enforces the admin role on resource creation', async () => {
    const body = {
      name: 'New Room',
      type: 'ROOM',
      timezone: 'UTC',
      slotMinutes: 30,
      maxBookingMinutes: 120,
      availabilityRules: [{ dayOfWeek: 1, start: '09:00', end: '10:00' }],
    };

    await request(app.getHttpServer())
      .post('/resources')
      .set('Authorization', `Bearer ${userToken}`)
      .send(body)
      .expect(403);

    const created = await request(app.getHttpServer())
      .post('/resources')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(body)
      .expect(201);

    expect(created.body.id).toBe(RESOURCE_ID);
    expect(bookingClient.calls.at(-1)?.pattern).toBe(BOOKING_PATTERNS.CREATE_RESOURCE);
  });

  it('reschedules and cancels through the booking service', async () => {
    await request(app.getHttpServer())
      .patch(`/bookings/${BOOKING.id}/reschedule`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ startAt: '2026-11-02T04:00:00.000Z', endAt: '2026-11-02T04:30:00.000Z' })
      .expect(200);

    expect(bookingClient.calls.at(-1)?.payload).toMatchObject({
      bookingId: BOOKING.id,
      userId: 'user-1',
      role: 'USER',
      startAt: '2026-11-02T04:00:00.000Z',
    });

    await request(app.getHttpServer())
      .delete(`/bookings/${BOOKING.id}`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ reason: 'Feeling better' })
      .expect(200);

    expect(bookingClient.calls.at(-1)?.payload).toMatchObject({
      bookingId: BOOKING.id,
      reason: 'Feeling better',
      userId: 'user-1',
    });
  });

  it('cancels without a request body', async () => {
    await request(app.getHttpServer())
      .delete(`/bookings/${BOOKING.id}`)
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200);

    const payload = bookingClient.calls.at(-1)?.payload;
    expect(payload).toMatchObject({ bookingId: BOOKING.id, userId: 'user-1' });
    expect(payload).not.toHaveProperty('reason');
  });

  it('echoes a caller-supplied correlation id and sends it over RPC', async () => {
    const response = await request(app.getHttpServer())
      .get('/bookings/me')
      .set('Authorization', `Bearer ${userToken}`)
      .set('x-correlation-id', 'corr-abc')
      .expect(200);

    expect(response.headers['x-correlation-id']).toBe('corr-abc');
    expect(bookingClient.calls[0]?.payload).toMatchObject({ correlationId: 'corr-abc' });
  });

  it('refreshes tokens without authentication', async () => {
    const response = await request(app.getHttpServer())
      .post('/auth/refresh')
      .send({ refreshToken: 'refresh-token-value-long-enough' })
      .expect(200);

    expect(response.body.accessToken).toBe('access');
    expect(authClient.calls[0]?.pattern).toBe(AUTH_PATTERNS.REFRESH);
  });

  it('refreshes from the httpOnly cookie without a request body', async () => {
    const agent = request.agent(app.getHttpServer());
    await agent
      .post('/auth/register')
      .send({ email: 'cookie@example.com', password: 'long-enough-password' })
      .expect(201);
    authClient.calls.length = 0;

    const response = await agent.post('/auth/refresh').send({}).expect(200);

    expect(response.body.accessToken).toBe('access');
    expect(authClient.calls.at(-1)?.payload).toMatchObject({
      refreshToken: 'refresh-token-value-long-enough',
    });
    const cookies = response.headers['set-cookie'] as unknown as string[];
    expect(cookies?.some((cookie) => cookie.startsWith('bp_refresh='))).toBe(true);
  });

  it('rejects refresh without a cookie or body token', async () => {
    const response = await request(app.getHttpServer())
      .post('/auth/refresh')
      .send({})
      .expect(401);

    expect(response.body.code).toBe(ERROR_CODES.UNAUTHORIZED);
    expect(authClient.calls).toHaveLength(0);
  });

  it('returns the current session claims from /auth/me', async () => {
    const response = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200);

    expect(response.body).toEqual({
      id: 'user-1',
      email: 'user@example.com',
      displayName: 'Test User',
      role: 'USER',
    });
  });

  it('clears the refresh cookie on logout', async () => {
    const agent = request.agent(app.getHttpServer());
    await agent
      .post('/auth/register')
      .send({ email: 'logout@example.com', password: 'long-enough-password' })
      .expect(201);

    const response = await agent
      .post('/auth/logout')
      .set('Authorization', `Bearer ${userToken}`)
      .send({})
      .expect(204);

    const cookies = response.headers['set-cookie'] as unknown as string[];
    expect(cookies?.some((cookie) => cookie.startsWith('bp_refresh=;'))).toBe(true);
  });

  it('protects the admin area and loads all bookings', async () => {
    await request(app.getHttpServer())
      .get('/admin/bookings')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(403);

    const response = await request(app.getHttpServer())
      .get('/admin/bookings')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(response.body).toHaveLength(1);
    expect(bookingClient.calls.at(-1)?.payload).toMatchObject({ role: 'ADMIN' });
  });

  it('lets an admin update and deactivate a resource', async () => {
    const updated = await request(app.getHttpServer())
      .patch(`/admin/resources/${RESOURCE_ID}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Updated Room' })
      .expect(200);
    expect(updated.body.name).toBe('Updated Room');

    const deactivated = await request(app.getHttpServer())
      .delete(`/admin/resources/${RESOURCE_ID}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(deactivated.body.active).toBe(false);
  });

  it('returns 500 without leaking an unexpected error', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    bookingHandlers[BOOKING_PATTERNS.CREATE] = () => {
      throw new Error('database password=hunter2');
    };

    const response = await postBooking().expect(500);

    expect(response.body).toMatchObject({
      code: ERROR_CODES.INTERNAL_ERROR,
      message: 'Internal server error',
    });
    expect(JSON.stringify(response.body)).not.toContain('hunter2');

    bookingHandlers[BOOKING_PATTERNS.CREATE] = () => BOOKING;
  });

  it('keeps the event enum stable for clients', () => {
    expect(EVENT_TYPES.BOOKING_CREATED).toBe('booking.created');
  });

  it('exposes an unauthenticated health endpoint', async () => {
    const response = await request(app.getHttpServer()).get('/health').expect(200);

    expect(response.body).toMatchObject({ status: 'ok', service: 'gateway' });
  });
});
