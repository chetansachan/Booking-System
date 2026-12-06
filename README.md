# Booking Platform

**Live:** <https://booking-web-spa.onrender.com> · **API:** <https://booking-platform-qk2i.onrender.com>

Hosted on Render's free tier - the first request after the service has been idle takes about 30 seconds to wake.


A full-stack appointment booking product: a tested NestJS microservices backend and a React + TypeScript frontend with a deliberately designed motion layer.

```
Booking-System/
├── backend/     NestJS monorepo: gateway, auth, booking, notification + 206 tests
├── frontend/    React 19 + Vite + TanStack Query + GSAP + Tailwind
└── docker-compose.yml
```

| Area | Stack | What it demonstrates |
|---|---|---|
| Backend | NestJS 11, RabbitMQ, PostgreSQL, SQL adapter, Jest | Database-enforced no-double-booking, transactional outbox, refresh-token rotation, idempotent consumers |
| Frontend | React 19, React Router, TanStack Query, Zustand, RHF + Zod, GSAP, MSW | Complete browse → book → confirm → manage flow, admin console, reduced-motion-safe animation |
| Tests | 206 backend + 28 frontend unit/component + 2 Playwright flows | Concurrency, failure handling, auth, accessibility of the slot grid, end-to-end booking |

Backend details: [`backend/README.md`](backend/README.md) · test catalogue: [`backend/docs/testing.md`](backend/docs/testing.md). Frontend details: [`frontend/README.md`](frontend/README.md).

---

## Quick start

### Option A — Docker Compose (whole product)

```bash
node scripts/generate-env.js
docker compose up --build
```

- Web app: <http://localhost:8080>
- API gateway: <http://localhost:3000/health>
- Mailpit: <http://localhost:8025>
- RabbitMQ management: <http://localhost:15672> (guest / guest)
- PostgreSQL from the host: `localhost:5433`

`node scripts/generate-env.js` creates a root `.env` with a fresh RS256 keypair and refuses to overwrite an existing file.

### Option B — run the two apps locally

Backend (requires PostgreSQL; RabbitMQ is only needed for the real event flow):

```bash
cd backend
npm ci
npm run keys:generate          # writes backend/.env with JWT keys
npm test                       # 164 unit tests
npm run test:e2e               # 34 e2e/module tests
npm run start:gateway          # :3000
npm run start:booking          # RabbitMQ consumer
npm run start:auth
npm run start:notification
```

Frontend:

```bash
cd frontend
npm ci
npm run dev                    # :5173, proxies /api to :3000
```

No backend? Build the UI against MSW fixtures:

```bash
cd frontend
VITE_USE_MOCKS=true npm run dev
```

### Demo accounts

| Role | Email | Password |
|---|---|---|
| User | `demo@example.com` | `demo1234` |
| Admin | `admin@example.com` | `admin1234` |

The auth service seeds these on boot. They are development conveniences and can be changed with `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` / `SEED_USER_EMAIL` / `SEED_USER_PASSWORD`.

---

## Architecture

```mermaid
flowchart LR
    browser[React SPA] -->|/api| nginx[nginx / Vite proxy]
    nginx --> gateway[NestJS Gateway]
    gateway -->|RPC| auth[Auth Service]
    gateway -->|RPC| booking[Booking Service]
    booking -->|same transaction| pg[(PostgreSQL)]
    booking -->|outbox relay| rabbit[(RabbitMQ)]
    auth -->|user.registered| rabbit
    rabbit --> notification[Notification Service]
```

- The browser never talks to a database. Access tokens are kept in memory; the refresh token is an `httpOnly` cookie set by the gateway.
- On load, the SPA calls `POST /auth/refresh`, then `GET /auth/me`. Concurrent 401s share a single refresh request.
- Booking creation uses an `Idempotency-Key`; a `409` refreshes availability and shakes the selected slot.
- The confirmation page never fakes an email "sent" state: the backend has no delivery-status endpoint, so it says "on its way".

---

## Backend

The backend lives entirely in [`backend/`](backend). Highlights:

- **Postgres exclusion constraint** on `(resource_id, tstzrange(start_at, end_at))`, tested with 20 parallel inserts where exactly one wins.
- **Transactional outbox** written in the same transaction as the booking; a relay publishes with retry/backoff and dead-letters after `maxAttempts`.
- **Refresh-token rotation** with theft detection (replay revokes the family) and a race-safe concurrent refresh path.
- **Idempotent notification consumer** with dedupe, retry TTL queue and terminal dead-letter handling.
- **Admin API** added for the frontend: list all bookings, list all resources, create/update/deactivate resources.
- **Cookie-based refresh sessions** for the SPA, while still returning tokens for API clients/tests.

Commands:

```bash
cd backend
npm run typecheck
npm test
npm run test:e2e
TEST_DATABASE_URL='postgres://postgres:postgres@localhost:5432/booking_test' npm run test:int
npm run test:all
npm run build
```

The integration project skips itself when `TEST_DATABASE_URL` is unset; that is intentional so `npm run test:all` can run anywhere without hiding a missing database.

---

## Frontend

The frontend lives entirely in [`frontend/`](frontend). Highlights:

- **Routes:** landing, resource browse + filters, resource detail with URL-addressable date/slot, login/register, booking ticket, my bookings, admin dashboard/resources/bookings, animated 404.
- **Booking flow:** date strip → accessible slot grid (`role="radiogroup"`, arrow-key navigation) → summary → confirm state machine → ticket. The selected slot survives the login redirect.
- **My bookings:** upcoming/past tabs, optimistic cancel with rollback, reschedule dialog reusing real availability.
- **Admin:** KPI dashboard, resource creation/deactivation, all-bookings table with status filters and cancellation.
- **Motion:** GSAP hero reveal, scroll reveals, staggered cards, slot enter, conflict shake, confirm button pending/success, page transitions, and a full `prefers-reduced-motion` path.
- **MSW mock mode** for UI development without RabbitMQ/Postgres.

Commands:

```bash
cd frontend
npm run typecheck
npm test                       # 28 unit/component tests
npm run build
VITE_USE_MOCKS=true npm run dev
npm run test:e2e               # Playwright + installed Chrome
```

The Playwright config starts Vite in mock mode automatically. On Linux CI it uses the Playwright Chromium download; locally it uses installed Chrome via `channel: 'chrome'`.

---

## Test status

Latest verified run:

| Suite | Tests | Command |
|---|---:|---|
| Backend unit | 164 | `cd backend && npm test` |
| Backend e2e | 34 | `cd backend && npm run test:e2e` |
| Backend PostgreSQL integration | 8 | `TEST_DATABASE_URL=... npm run test:int` |
| Frontend unit/component | 28 | `cd frontend && npm test` |
| Frontend Playwright (MSW) | 2 | `cd frontend && npm run test:e2e` |

Backend coverage with the integration project enabled was **90.75% statements / 92.32% lines** at the last measurement.

---

## Known limitations

- Auth, users, refresh-token storage, notifications and dead letters use in-memory reference adapters; only bookings have a PostgreSQL adapter. Restarting the backend resets accounts except the seeded demo users (and pending sessions).
- The mailer logs instead of sending SMTP. Mailpit is provisioned for a future Nodemailer adapter.
- The frontend API types are hand-written to mirror the backend contracts. Generating them from an OpenAPI document is a next step (the gateway does not expose Swagger yet).
- Publisher confirms are not enabled, and delivery is at-least-once: a crash after sending but before recording can duplicate an email.
- The demo accounts and `COOKIE_SECURE=false` are for local development, not production.

## Next steps

1. Postgres adapters for auth and notification + migrations.
2. Real SMTP adapter and Mailpit assertions in the Playwright flow.
3. OpenAPI generation + contract diff in CI.
4. OpenTelemetry traces and DLQ metrics.
5. Load-testing the booking endpoint and comparing exclusion constraints with serializable transactions.
