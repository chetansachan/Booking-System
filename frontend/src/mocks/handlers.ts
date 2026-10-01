import { http, HttpResponse, delay } from 'msw';
import { DateTime } from 'luxon';
import type {
  Availability,
  Booking,
  Resource,
  SessionUser,
} from '@/lib/api/types';

const resources: Resource[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Dr. Meera Nair',
    type: 'DOCTOR',
    timezone: 'Asia/Kolkata',
    slotMinutes: 30,
    maxBookingMinutes: 120,
    active: true,
    availabilityRules: [1, 2, 3, 4, 5].flatMap((dayOfWeek) => [
      { dayOfWeek, start: '09:00', end: '12:00' },
      { dayOfWeek, start: '14:00', end: '17:00' },
    ]),
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Focus Room 2',
    type: 'ROOM',
    timezone: 'UTC',
    slotMinutes: 60,
    maxBookingMinutes: 240,
    active: true,
    availabilityRules: [1, 2, 3, 4, 5].map((dayOfWeek) => ({
      dayOfWeek,
      start: '08:00',
      end: '18:00',
    })),
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    name: 'Studio Mira',
    type: 'STYLIST',
    timezone: 'Europe/London',
    slotMinutes: 45,
    maxBookingMinutes: 180,
    active: true,
    availabilityRules: [2, 3, 4, 5, 6].map((dayOfWeek) => ({
      dayOfWeek,
      start: '10:00',
      end: '18:00',
    })),
  },
];

let bookings: Booking[] = [];
let user: SessionUser | null = null;

const TOKENS = {
  accessToken: 'mock-access-token',
  refreshToken: 'mock-refresh-token',
  tokenType: 'Bearer' as const,
  accessTokenExpiresIn: 900,
  refreshTokenExpiresAt: DateTime.now().plus({ days: 30 }).toISO() ?? '',
};

function restoreUser(): SessionUser | null {
  if (user) return user;
  if (typeof localStorage === 'undefined') return null;
  const email = localStorage.getItem('bp-mock-user');
  if (!email) return null;
  user = {
    id: email.startsWith('admin') ? 'admin-1' : 'user-1',
    email,
    displayName: email.startsWith('admin') ? 'Platform Admin' : 'Demo User',
    role: email.startsWith('admin') ? 'ADMIN' : 'USER',
  };
  return user;
}

function rememberUser(next: SessionUser): void {
  user = next;
  if (typeof localStorage !== 'undefined') localStorage.setItem('bp-mock-user', next.email);
}

function authError(): Response {
  return HttpResponse.json(
    { code: 'UNAUTHORIZED', message: 'Mock session required', statusCode: 401 },
    { status: 401 },
  );
}

function slotsFor(resource: Resource, date: string): Availability {
  const day = DateTime.fromISO(date, { zone: resource.timezone });
  const slots =
    day.isValid
      ? resource.availabilityRules
          .filter((rule) => rule.dayOfWeek === day.weekday)
          .flatMap((rule) => {
            const result = [];
            let cursor = DateTime.fromISO(`${date}T${rule.start}:00`, {
              zone: resource.timezone,
            });
            const end = DateTime.fromISO(`${date}T${rule.end}:00`, {
              zone: resource.timezone,
            });
            while (cursor.plus({ minutes: resource.slotMinutes }) <= end) {
              const next = cursor.plus({ minutes: resource.slotMinutes });
              const startAt = cursor.toUTC().toISO() ?? '';
              const overlap = bookings.some(
                (booking) =>
                  booking.resourceId === resource.id &&
                  booking.status === 'CONFIRMED' &&
                  DateTime.fromISO(booking.startAt).toMillis() < next.toMillis() &&
                  DateTime.fromISO(booking.endAt).toMillis() > cursor.toMillis(),
              );
              result.push({ startAt, endAt: next.toUTC().toISO() ?? '', available: !overlap });
              cursor = next;
            }
            return result;
          })
      : [];

  return {
    resourceId: resource.id,
    date,
    timezone: resource.timezone,
    slotMinutes: resource.slotMinutes,
    slots,
  };
}

export const handlers = [
  http.post('/api/auth/login', async ({ request }) => {
    await delay(250);
    const body = (await request.json()) as { email: string };
    const admin = body.email.toLowerCase().startsWith('admin');
    const nextUser: SessionUser = {
      id: admin ? 'admin-1' : 'user-1',
      email: body.email.toLowerCase(),
      displayName: admin ? 'Platform Admin' : 'Demo User',
      role: admin ? 'ADMIN' : 'USER',
    };
    rememberUser(nextUser);
    return HttpResponse.json({ user: nextUser, tokens: TOKENS });
  }),

  http.post('/api/auth/register', async ({ request }) => {
    await delay(300);
    const body = (await request.json()) as { email: string; displayName?: string };
    const nextUser: SessionUser = {
      id: 'user-1',
      email: body.email.toLowerCase(),
      displayName: body.displayName || 'New User',
      role: 'USER',
    };
    rememberUser(nextUser);
    return HttpResponse.json({ user: nextUser, tokens: TOKENS }, { status: 201 });
  }),

  http.post('/api/auth/refresh', async () => {
    await delay(120);
    if (!restoreUser()) return authError();
    return HttpResponse.json(TOKENS);
  }),

  http.post('/api/auth/logout', () => {
    user = null;
    if (typeof localStorage !== 'undefined') localStorage.removeItem('bp-mock-user');
    return new HttpResponse(null, { status: 204 });
  }),

  http.get('/api/auth/me', () => {
    const current = restoreUser();
    return current ? HttpResponse.json(current) : authError();
  }),

  http.get('/api/resources', async () => {
    await delay(200);
    const current = restoreUser();
    return HttpResponse.json(resources.filter((resource) => resource.active || current?.role === 'ADMIN'));
  }),

  http.get('/api/resources/:id/availability', async ({ params, request }) => {
    await delay(220);
    const resource = resources.find((item) => item.id === params.id);
    if (!resource) {
      return HttpResponse.json({ code: 'NOT_FOUND', message: 'Resource not found', statusCode: 404 }, { status: 404 });
    }
    const url = new URL(request.url);
    return HttpResponse.json(slotsFor(resource, url.searchParams.get('date') ?? ''));
  }),

  http.get('/api/bookings/me', async () => {
    await delay(180);
    const current = restoreUser();
    if (!current) return authError();
    return HttpResponse.json(bookings.filter((booking) => booking.userId === current.id));
  }),

  http.post('/api/bookings', async ({ request }) => {
    await delay(400);
    const current = restoreUser();
    if (!current) return authError();
    const body = (await request.json()) as { resourceId: string; startAt: string; endAt: string };
    const resource = resources.find((item) => item.id === body.resourceId);
    if (!resource) {
      return HttpResponse.json({ code: 'NOT_FOUND', message: 'Resource not found', statusCode: 404 }, { status: 404 });
    }
    const conflict = bookings.some(
      (booking) =>
        booking.resourceId === body.resourceId &&
        booking.status === 'CONFIRMED' &&
        DateTime.fromISO(booking.startAt).toMillis() < DateTime.fromISO(body.endAt).toMillis() &&
        DateTime.fromISO(booking.endAt).toMillis() > DateTime.fromISO(body.startAt).toMillis(),
    );
    if (conflict) {
      return HttpResponse.json(
        { code: 'BOOKING_CONFLICT', message: 'That slot was just taken.', statusCode: 409 },
        { status: 409 },
      );
    }
    const booking: Booking = {
      id: crypto.randomUUID(),
      userId: current.id,
      userEmail: current.email,
      resourceId: resource.id,
      resourceName: resource.name,
      startAt: body.startAt,
      endAt: body.endAt,
      status: 'CONFIRMED',
      createdAt: DateTime.now().toISO() ?? '',
      cancelledAt: null,
      cancelReason: null,
    };
    bookings = [booking, ...bookings];
    return HttpResponse.json(booking, { status: 201 });
  }),

  http.delete('/api/bookings/:id', async ({ params, request }) => {
    await delay(250);
    const current = restoreUser();
    if (!current) return authError();
    const body = (await request.json().catch(() => ({}))) as { reason?: string };
    const booking = bookings.find((item) => item.id === params.id);
    if (!booking) {
      return HttpResponse.json({ code: 'NOT_FOUND', message: 'Booking not found', statusCode: 404 }, { status: 404 });
    }
    booking.status = 'CANCELLED';
    booking.cancelledAt = DateTime.now().toISO();
    booking.cancelReason = body.reason ?? null;
    return HttpResponse.json(booking);
  }),

  http.patch('/api/bookings/:id/reschedule', async ({ params, request }) => {
    await delay(350);
    const current = restoreUser();
    if (!current) return authError();
    const body = (await request.json()) as { startAt: string; endAt: string };
    const booking = bookings.find((item) => item.id === params.id);
    if (!booking) {
      return HttpResponse.json({ code: 'NOT_FOUND', message: 'Booking not found', statusCode: 404 }, { status: 404 });
    }
    booking.startAt = body.startAt;
    booking.endAt = body.endAt;
    return HttpResponse.json(booking);
  }),

  http.get('/api/admin/bookings', async () => {
    await delay(200);
    const current = restoreUser();
    if (current?.role !== 'ADMIN') {
      return HttpResponse.json({ code: 'FORBIDDEN', message: 'Admin only', statusCode: 403 }, { status: 403 });
    }
    return HttpResponse.json(bookings);
  }),

  http.get('/api/admin/resources', async () => {
    const current = restoreUser();
    if (current?.role !== 'ADMIN') {
      return HttpResponse.json({ code: 'FORBIDDEN', message: 'Admin only', statusCode: 403 }, { status: 403 });
    }
    return HttpResponse.json(resources);
  }),

  http.post('/api/resources', async ({ request }) => {
    const current = restoreUser();
    if (current?.role !== 'ADMIN') {
      return HttpResponse.json({ code: 'FORBIDDEN', message: 'Admin only', statusCode: 403 }, { status: 403 });
    }
    const body = (await request.json()) as Omit<Resource, 'id' | 'active'>;
    const resource: Resource = { ...body, id: crypto.randomUUID(), active: true };
    resources.push(resource);
    return HttpResponse.json(resource, { status: 201 });
  }),

  http.patch('/api/admin/resources/:id', async ({ params, request }) => {
    const current = restoreUser();
    if (current?.role !== 'ADMIN') {
      return HttpResponse.json({ code: 'FORBIDDEN', message: 'Admin only', statusCode: 403 }, { status: 403 });
    }
    const resource = resources.find((item) => item.id === params.id);
    if (!resource) {
      return HttpResponse.json({ code: 'NOT_FOUND', message: 'Resource not found', statusCode: 404 }, { status: 404 });
    }
    Object.assign(resource, await request.json());
    return HttpResponse.json(resource);
  }),

  http.delete('/api/admin/resources/:id', async ({ params }) => {
    const current = restoreUser();
    if (current?.role !== 'ADMIN') {
      return HttpResponse.json({ code: 'FORBIDDEN', message: 'Admin only', statusCode: 403 }, { status: 403 });
    }
    const resource = resources.find((item) => item.id === params.id);
    if (!resource) {
      return HttpResponse.json({ code: 'NOT_FOUND', message: 'Resource not found', statusCode: 404 }, { status: 404 });
    }
    resource.active = false;
    return HttpResponse.json(resource);
  }),
];
