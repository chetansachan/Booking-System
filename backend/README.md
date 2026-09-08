# Booking Platform

A NestJS microservices reference implementation of appointment booking (a resource such as a doctor or meeting room has weekly availability; users book time ranges). The project exists to answer one question with executable evidence:

> **How do you prove the system does not double-book, lose an event when a transaction commits, or send the same email twice?**

The answer is **206 automated tests** across three layers, including a real PostgreSQL exclusion-constraint race and an in-process booking → outbox → RabbitMQ-shaped event → notification flow.

| Project | Suites | Tests | Command | Infrastructure |
|---|---:|---:|---|---|
| Unit | 18 | 164 | `npm test` | none |
| E2E / HTTP | 3 | 34 | `npm run test:e2e` | none |
| PostgreSQL integration | 1 | 8 | `npm run test:int` | PostgreSQL |
| **Total** | **22** | **206** | `npm run test:all` | Postgres for the integration project |

Latest run: **22 suites / 206 tests passing**. Coverage across all projects: **90.75% statements / 92.32% lines** (set `TEST_DATABASE_URL` so the integration suite is included).

This directory is the backend half of a two-app repo. The React client lives in [`../frontend`](../frontend) and the root overview is [`../README.md`](../README.md).

---

## 1. Architecture

```mermaid
flowchart LR
    client[Client] -->|REST :3000| gateway[API Gateway]
    gateway -->|RPC: auth.*| auth[Auth Service]
    gateway -->|RPC: bookings.*, availability.*| booking[Booking Service]
    booking -->|transaction| pg[(booking_db)]
    booking -->|same tx| outbox[(outbox_events)]
    outbox -->|relay| mq[(RabbitMQ)]
    auth -->|user.registered| mq
    mq -->|booking.created / cancelled / rescheduled| notification[Notification Service]
    notification --> mailer[Mailer]
```

Two communication styles, deliberately separated:

| Kind | NestJS API | Example | Semantics |
|---|---|---|---|
| Request/response | `client.send()` + `@MessagePattern()` | Gateway asks booking for availability | Caller waits; bounded by a 5 s timeout |
| Event | `client.emit()` + `@EventPattern()` | Booking announces `booking.created` | Fire-and-forget, consumed asynchronously |

The gateway is the only public service. It verifies RS256 JWTs locally with the auth service's public key and injects `userId`/`email`/`role` into RPC payloads. Services never trust a user id from the request body (proved by an HTTP e2e test).

The booking service owns the only relational database adapter in this repo. Authentication and notification use in-memory reference adapters so their behaviour (rotation, dedupe, retry) is testable without infrastructure; the interfaces are the seams where Prisma/Postgres adapters belong. The booking service switches to `PostgresBookingStore` automatically when `DATABASE_URL` is set.

---

## 2. Quick start

Requirements: Node.js 22+, npm, and (for the integration project) PostgreSQL 14+.

```bash
npm ci

npm run typecheck
npm test               # 164 unit tests
npm run test:e2e       # 34 e2e/module-wiring tests
npm run test:all       # integration project is skipped unless TEST_DATABASE_URL is set
```

Run the PostgreSQL proof (it creates the database if your role can `CREATEDB`, then rebuilds the schema):

```bash
# macOS / Linux
export TEST_DATABASE_URL='postgres://postgres:postgres@localhost:5432/booking_test'
npm run test:int

# Windows PowerShell
$env:TEST_DATABASE_URL='postgres://postgres:postgres@localhost:5432/booking_test'
npm run test:int
```

If you are using the Compose database instead of a local PostgreSQL, use port **5433**:

```bash
TEST_DATABASE_URL='postgres://postgres:postgres@localhost:5433/booking_test' npm run test:int
```

The schema lives in [`apps/booking/sql/001_booking_schema.sql`](apps/booking/sql/001_booking_schema.sql). The test helper is [`test/support/test-db.ts`](test/support/test-db.ts).

### Docker Compose

The Compose stack lives at the repository root and starts the backend plus the React frontend:

```bash
cd ..
node scripts/generate-env.js
docker compose up --build
```

Then:

- Web app: <http://localhost:8080>
- API gateway: <http://localhost:3000/health>
- Mailpit UI: <http://localhost:8025>
- RabbitMQ management: <http://localhost:15672> (guest / guest)
- PostgreSQL from the host: `localhost:5433` (the container port stays 5432)

Demo accounts seeded by the auth service: `demo@example.com / demo1234` and `admin@example.com / admin1234`.

The gateway sets the refresh token as an `httpOnly`, `SameSite=Lax` cookie (path `/`). `COOKIE_SECURE=true` is required behind HTTPS; the local Compose demo uses plain HTTP.

If you change the schema after the Postgres volume has been initialised, reset it:

```bash
docker compose down -v
docker compose up --build
```

---

## 3. The tests

### 3.1 Unit tests (164)

Pure service logic, fixed clocks, no broker, no database:

- **Availability** – slot generation, booking subtraction, past slots, alignment, overnight windows, overlapping-rule dedupe, and both DST boundaries in `America/New_York`:
  - spring forward 2026-03-08: `01:00–04:00` yields **4** slots (the 02:00 hour does not exist);
  - fall back 2026-11-01: the same window yields **8** slots (01:00–02:00 happens twice).
- **Booking** – creation rules, idempotency keys, cancellation cutoff exactly at 2 h, owner/admin authorization, rescheduling, outbox envelope contents, correlation propagation, invalid inputs.
- **Concurrency** – 20 parallel creates for one slot: exactly one fulfils, 19 receive `BOOKING_CONFLICT`; 20 parallel retries with one idempotency key collapse to one booking.
- **Outbox relay** – publish, mark published, exponential retry, dead-letter after `maxAttempts`, batch size, and two relay instances racing without double-publishing.
- **Auth** – scrypt hashing, RS256 claims, refresh-token rotation, replay → whole-family revocation, expiry, concurrent refresh (one winner, nine `REFRESH_TOKEN_RACE`), logout.
- **Notification** – dedupe on event id, concurrent duplicate delivery, retry after SMTP failure, exhaustion, poison payloads, HTML escaping, template rendering.
- **Gateway** – JWT signature/issuer/audience/expiry enforcement, role guard, exception mapping (including `409`/`504`/`502`), correlation context, RPC timeout.

### 3.2 E2E / HTTP tests (28)

A real Nest application is booted with `supertest`; only the broker clients are replaced by recording fakes:

- register without a token; protected route without/with an expired token;
- identity injection: a body-supplied `userId` is rejected by the validation whitelist, not trusted;
- `Idempotency-Key` forwarding; correlation id echo and RPC propagation;
- `RpcException` domain payload → HTTP `409`; validation arrays → `400`; unexpected errors → `500` with no internal message leakage;
- admin-only resource creation (`403` for `USER`, `201` for `ADMIN`);
- reschedule/cancel payload shape;
- module wiring for auth, booking, and notification (including a real signed token and a real booking service with seeded resources);
- full in-process flow: booking → transactional outbox → relay → notification handler → recorded email, duplicate delivery, cancellation, reschedule, poison dead-letter.

### 3.3 PostgreSQL integration tests (8)

Run against a real database and the actual exclusion constraint:

| Test | What it proves |
|---|---|
| 20 concurrent inserts, same slot | Exactly one row commits; 19 raise `23P01`, translated to `BookingConflictError` |
| 10 concurrent retries, same idempotency key | All resolve to one booking id; one outbox row |
| Failed insert + outbox write | The outbox row is rolled back with the booking (no phantom email) |
| Adjacent ranges | `[start, end)` semantics allow back-to-back bookings |
| Range query boundaries | Only confirmed overlapping rows are returned |
| Overlapping update | The update is rejected and the existing row is unchanged |
| Two relay instances claim concurrently | Each outbox row is claimed exactly once (`FOR UPDATE SKIP LOCKED`) |
| Same idempotency key, different users | Keys are scoped per user |

The database is the authority, not the application check:

```sql
ALTER TABLE bookings
  ADD CONSTRAINT no_overlapping_bookings
  EXCLUDE USING gist (
    resource_id WITH =,
    tstzrange(start_at, end_at, '[)') WITH &&
  ) WHERE (status = 'CONFIRMED');
```

### 3.4 Test catalogue

A scenario-by-scenario matrix (IDs, inputs, expected error codes, file names) is in [`docs/testing.md`](docs/testing.md).

---

## 4. Failure handling

| Scenario | Behaviour | Test evidence |
|---|---|---|
| Notification service down | Durable queue holds messages; no data loss | Queue declared `durable: true`, `persistent: true`; topology in [`docker/rabbitmq/definitions.json`](docker/rabbitmq/definitions.json) |
| SMTP temporary failure | `nack(false)` → retry queue with 30 s TTL → main queue; attempts recorded | `notification.consumer.spec.ts`, `notification.handler.spec.ts` |
| Max attempts exceeded | Event marked `FAILED`; terminal error; recorded in dead-letter sink, then acked | `notification.handler.spec.ts`, `notification.consumer.spec.ts` |
| Poison payload | Rejected before any delivery record; dead-lettered, then acked (never retried) | `notification.handler.spec.ts` |
| Duplicate delivery | `processed_messages` / unique message id; one email | handler and full-flow e2e |
| Booking service down | Gateway RPC timeout → clean `504` | `rpc.spec.ts` |
| Crash between send and mark-sent | At-least-once window; a duplicate email is possible | documented limitation below |

Terminal failures are acked **after** the dead-letter sink records them. Re-nacking a malformed payload would loop forever; retryable failures are the only path that goes back through the retry TTL queue. In production the sink must be durable (DLQ publish and/or a `dead_letters` table).

---

## 5. Design decisions

- **Postgres exclusion constraint for double-booking.** Application checks are a UX nicety; the constraint is the correctness guarantee. `tstzrange(..., '[)')` makes adjacent bookings legal.
- **Transactional outbox.** Booking and event commit atomically, so there is no "booking exists, email lost" window and no event for a rolled-back booking. Delivery is at-least-once; consumers are idempotent.
- **Idempotency keys.** `UNIQUE (user_id, idempotency_key)` plus a read-before-insert and a race-safe lookup on `23505`/`23P01`/`40P01`. Same-key retries take a transaction-scoped advisory lock before inserting, because concurrent retries can otherwise deadlock while Postgres checks the exclusion and unique indexes in different orders.
- **Refresh-token rotation with family reuse detection.** Only SHA-256 hashes are stored. Replaying a rotated token revokes the family. A genuine concurrent refresh is treated as a race (`409`) and does **not** revoke the winner's token.
- **Cookie session at the edge.** The gateway sets the refresh token as an `httpOnly`, `SameSite=Lax` cookie for the SPA while still returning tokens to non-browser clients.
- **RS256 at the edge.** The gateway verifies locally; auth owns the private key.
- **Denormalized event payloads.** `booking.created` carries the user's email and the resource name/timezone, so notification never calls auth or booking. Events are facts about the past.
- **UTC on the wire and in the database.** IANA timezones live on resources; Luxon converts at the edges. DST is tested, not assumed.
- **Terminal vs retryable failures.** Poison/exhausted messages are recorded and acked; transient failures are nacked to a TTL retry queue.

---

## 6. Repository layout

```
apps/
  gateway/        HTTP, JWT guard, roles, exception filter, RPC clients
  auth/           register/login/refresh/logout, token rotation, user.registered
  booking/        resources, availability, bookings, outbox relay, Postgres store
  notification/   dedupe, templates, mailer port, retry/DLQ consumer
libs/
  contracts/      patterns, event envelopes, DTOs, error codes, JWT constants
  common/         clock, correlation-id (AsyncLocalStorage), RPC filter, publisher
test/
  e2e/            HTTP e2e, module wiring, in-process booking→email flow
  integration/    PostgreSQL exclusion/idempotency/outbox tests
  support/        fixtures, JWT keys, fake ClientProxy, test-db helper
apps/booking/sql/001_booking_schema.sql
docker/           Postgres init, RabbitMQ definitions (DLX/retry/DLQ)
docs/testing.md   scenario catalogue
```

---

## 7. Configuration

| Variable | Used by | Purpose |
|---|---|---|
| `PORT` | gateway | HTTP port (default 3000) |
| `RABBITMQ_URL` | all | AMQP connection string |
| `JWT_PRIVATE_KEY` | auth | PEM private key (literal `\n` accepted) |
| `JWT_PUBLIC_KEY` | gateway | PEM public key |
| `DATABASE_URL` | booking | Enables `PostgresBookingStore`; unset → in-memory adapter |
| `OUTBOX_POLL_MS` | booking | Relay interval; `0` disables the poller |
| `WEB_ORIGIN` | gateway | Comma-separated browser origins allowed with credentials |
| `COOKIE_SECURE` | gateway | `true` behind HTTPS; `false` for the HTTP demo |
| `SEED_*_EMAIL` / `SEED_*_PASSWORD` | auth | Demo account seeding |
| `TEST_DATABASE_URL` | tests | Enables the integration project |

---

## 8. Honest limitations

- Auth, users, refresh tokens, notifications, and dead letters use in-memory adapters. The interfaces and SQL are ready; Prisma/TypeORM adapters are not included. Data is lost on restart in the demo.
- The mailer logs instead of speaking SMTP. Mailpit is provisioned in Compose for a Nodemailer adapter, but that adapter is intentionally out of scope for the test exercise.
- NestJS's RMQ transport addresses queues, not a topic exchange. One notification consumer is supported; multiple independent consumers of the same event need a topic exchange (`@golevelup/nestjs-rabbitmq`) or one queue per service.
- Publisher confirms are not enabled: the relay marks an event published when `emit` resolves, not when the broker confirms it. A production relay should use a confirm channel.
- Delivery is at-least-once. A crash after the email is sent and before `markSent` can duplicate an email; the dedupe row narrows but does not eliminate that window.
- No Swagger, Helmet, throttler, Prometheus metrics, OpenTelemetry tracing, or CI Docker-image publishing yet. The CI workflow runs typecheck, all three test layers, and the build.
- Integration tests assume a role that can create databases and `btree_gist`; on managed Postgres, pre-create `booking_test` and run the schema manually.

## 9. What I would do next

1. Replace the in-memory auth/notification adapters with Postgres/Prisma and run the same test suite against them.
2. Add a real SMTP adapter and Mailpit assertion to the e2e flow.
3. Publish events through a topic exchange with per-service queues; add a contract test for event schemas.
4. Add OpenTelemetry trace propagation alongside the correlation id, and a DLQ depth metric.
5. Load-test the booking endpoint and compare the exclusion constraint with `SERIALIZABLE`/pessimistic locking.


