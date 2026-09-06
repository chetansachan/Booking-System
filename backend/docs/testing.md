# Test catalogue

This document maps every important behaviour to the test that proves it. Test IDs are stable labels for review comments and PR descriptions; the test names in the files are the source of truth.

## 1. How the suite is organised

| Jest project | `testMatch` | Tests | Infrastructure |
|---|---|---:|---|
| `unit` | `apps/**/*.spec.ts`, `libs/**/*.spec.ts` | 164 | none |
| `e2e` | `test/e2e/**/*.e2e-spec.ts` | 34 | none (broker clients are fakes) |
| `integration` | `test/integration/**/*.int-spec.ts` | 8 | PostgreSQL via `TEST_DATABASE_URL` |

Commands:

```bash
npm test                 # unit
npm run test:e2e         # HTTP, flow, module wiring
npm run test:int         # PostgreSQL; skipped when TEST_DATABASE_URL is unset
npm run test:all         # all projects
npm run test:coverage    # all projects + coverage
```

The integration project deliberately **skips** instead of silently passing when `TEST_DATABASE_URL` is absent. A green `npm run test:all` without the variable means "unit + e2e passed, database tests not run", not "everything passed".

### Isolation rules

- Time is a dependency (`CLOCK`): every test uses `FixedClock`, never `Date.now()` inside assertions.
- Fixture "now" is `2026-11-02T00:00:00Z`, a Monday. In `Asia/Kolkata` that is 05:30, so the 09:00–11:00 resource window is entirely in the future.
- The default booking slot is 09:00–09:30 IST = `2026-11-02T03:30:00Z`–`04:00:00Z`.
- Integration tests run `TRUNCATE outbox_events, bookings` before each test and rebuild the schema once per run.
- RabbitMQ and SMTP are never required. `FakeClientProxy`, `RecordingPublisher`, and `RecordingMailer` record calls and inject failures on demand.

## 2. Shared infrastructure (`libs/`)

| ID | Scenario | Expected | File |
|---|---|---|---|
| C-01 | Valid incoming `x-correlation-id` | Reused in request, response header, and AsyncLocalStorage | `correlation.spec.ts` |
| C-02 | Missing header | UUID generated and echoed | same |
| C-03 | Unsafe header (spaces/newline) | Replaced with a UUID | same |
| C-04 | Duplicate header array | First value used | same |
| C-05 | Explicit id vs ambient id | Explicit wins | same |
| C-06 | Invalid explicit id | Falls back to ambient/generated | same |
| C-07 | Context after callback | Cleared (no leakage between requests) | same |
| C-08 | `DomainError` crossing the broker | Serialized as an `RpcException` payload with `code`, `message`, `status`, `details` | `domain-rpc.filter.spec.ts` |

## 3. Availability (`apps/booking/src/availability`)

| ID | Scenario | Expected | File |
|---|---|---|---|
| AV-01 | Monday 09:00–11:00, 30-min slots | 4 aligned slots, all available | `availability.service.spec.ts` |
| AV-02 | One booked slot | Only the overlapping slot is unavailable | same |
| AV-03 | Adjacent booking | Previous slot unavailable, next slot available | same |
| AV-04 | Cancelled booking | Ignored | same |
| AV-05 | Slots already started | Unavailable | same |
| AV-06 | Slot starting exactly at `now` | Unavailable (strictly future) | same |
| AV-07 | No rule for the weekday | Empty array | same |
| AV-08 | Malformed date (`02-11-2026`) | `VALIDATION_FAILED` | same |
| AV-09 | Impossible date (`2026-02-30`) | `VALIDATION_FAILED` | same |
| AV-10 | Invalid IANA timezone | `VALIDATION_FAILED` | same |
| AV-11 | Malformed rule time (`9:00`) | `VALIDATION_FAILED` | same |
| AV-12 | DST spring forward, `America/New_York`, 01:00–04:00 | 4 slots; 02:00 hour absent; UTC starts `06:00`, `06:30`, `07:00`, `07:30` | same |
| AV-13 | DST fall back, same window | 8 slots; repeated 01:00 hour present; UTC starts `05:00`…`08:30` | same |
| AV-14 | Overnight rule 22:00–00:00 | Slots starting on the requested day, none leaking into the next | same |
| AV-15 | Overlapping rules | Duplicate slot instants deduped | same |
| AV-16 | Rules out of order | Result sorted by instant | same |

## 4. Booking rules (`apps/booking/src/bookings`)

### Creation

| ID | Scenario | Expected | File |
|---|---|---|---|
| BC-01 | Valid request | `CONFIRMED`, 30 min, correct resource snapshot | `booking.service.spec.ts` |
| BC-02 | Successful create | Exactly one `booking.created` outbox row with email/resource/timezone snapshot | same |
| BC-03 | No correlation id supplied | Generated UUID on the event | same |
| BC-04 | Same idempotency key replayed | Original booking returned; no second row/event | same |
| BC-05 | Same key, different user | Both bookings created (key scoped per user) | same |
| BC-06 | Unknown resource | `NOT_FOUND` / 404 | same |
| BC-07 | Inactive resource | `RESOURCE_INACTIVE` / 409 | same |
| BC-08 | Start in the past | `VALIDATION_FAILED` / 422 | same |
| BC-09 | `endAt <= startAt` | `VALIDATION_FAILED` | same |
| BC-10 | Start not on a slot boundary (09:15) | `VALIDATION_FAILED` | same |
| BC-11 | Duration not a multiple of the slot (45 min) | `VALIDATION_FAILED` | same |
| BC-12 | Duration above resource max (2.5 h vs 2 h) | `VALIDATION_FAILED` | same |
| BC-13 | Range spanning local midnight | `VALIDATION_FAILED` ("same local day") | same |
| BC-14 | Start outside availability rules | `VALIDATION_FAILED` | same |
| BC-15 | Slot already booked | `SLOT_UNAVAILABLE` / 409 | same |
| BC-16 | Idempotency key > 200 chars | `VALIDATION_FAILED` | same |
| BC-17 | Business failure class | `DomainError`, never an HTTP exception | same |

### Cancellation

| ID | Scenario | Expected | File |
|---|---|---|---|
| CA-01 | Owner cancels | `CANCELLED`, trimmed reason, `cancelledAt`, outbox event | `booking.service.spec.ts` |
| CA-02 | Another regular user | `FORBIDDEN` / 403 | same |
| CA-03 | Admin | Allowed | same |
| CA-04 | Exactly 2 h before start | Allowed (boundary inclusive) | same |
| CA-05 | 2 h + 1 ms before start | `CANCELLATION_CUTOFF_PASSED` / 422 | same |
| CA-06 | Already cancelled | `INVALID_BOOKING_STATUS` / 409 | same |
| CA-07 | Unknown booking | `NOT_FOUND` | same |

### Reschedule

| ID | Scenario | Expected | File |
|---|---|---|---|
| RS-01 | Move to a free slot | Updated; event contains old and new times | `booking.service.spec.ts` |
| RS-02 | Another regular user | `FORBIDDEN` | same |
| RS-03 | Target occupied | `SLOT_UNAVAILABLE` / 409 | same |
| RS-04 | Cancelled booking | `INVALID_BOOKING_STATUS` | same |
| RS-05 | After cancellation cutoff | `CANCELLATION_CUTOFF_PASSED` | same |
| RS-06 | Target in the past | `VALIDATION_FAILED` | same |

### Read + concurrency

| ID | Scenario | Expected | File |
|---|---|---|---|
| LS-01 | Caller's bookings | Only own bookings, newest start first | `booking.service.spec.ts` |
| LS-02 | No bookings | `[]` | same |
| CC-01 | 20 parallel creates, same slot | 1 fulfilled, 19 `BOOKING_CONFLICT`, 1 row, 1 outbox row | `booking.concurrency.spec.ts` |
| CC-02 | 20 parallel retries, same key | All resolve to the same id, 1 row, 1 event | same |
| CC-03 | 3 adjacent ranges in parallel | All succeed | same |

## 5. Outbox (`apps/booking/src/outbox`)

| ID | Scenario | Expected | File |
|---|---|---|---|
| OB-01 | Two pending events | Published in order, marked `PUBLISHED`, timestamp recorded | `outbox.relay.spec.ts` |
| OB-02 | Relay runs twice | No duplicate publish | same |
| OB-03 | Broker fails once | Retry scheduled with backoff; early run skips; later run publishes | same |
| OB-04 | Broker fails every time | `DEAD` after `maxAttempts`; error retained; no further attempts | same |
| OB-05 | Broker down | Event remains `PENDING` (not lost) | same |
| OB-06 | Batch limit 2 of 3 | Exactly 2 published | same |
| OB-07 | Two relay instances race | Each event published once (lease/claim) | same |
| OB-08 | Poller disabled (`OUTBOX_POLL_MS=0`) | No timer, no relay call | `outbox.poller.spec.ts` |
| OB-09 | Relay failure | Poller swallows and keeps ticking | same |

## 6. Authentication (`apps/auth`)

### Password hashing

| ID | Scenario | Expected | File |
|---|---|---|---|
| PH-01 | Hash | Versioned `scrypt$salt$hash`, plaintext absent | `password.hasher.spec.ts` |
| PH-02 | Correct password | `true` | same |
| PH-03 | Wrong password | `false` | same |
| PH-04 | Same password twice | Different salts; both verify | same |
| PH-05 | Malformed stored hash | `false`, no throw | same |
| PH-06 | Dummy hash | Never verifies a normal password | same |

### Tokens

| ID | Scenario | Expected | File |
|---|---|---|---|
| TS-01 | Issue pair | RS256 access token with `sub/email/role/typ/jti`, 900 s TTL | `token.service.spec.ts` |
| TS-02 | Refresh storage | Only SHA-256 hash stored, never the raw token | same |
| TS-03 | Rotate | New refresh token; old row revoked with `replacedBy` | same |
| TS-04 | Replay a rotated token | `REFRESH_TOKEN_REUSED`; whole family revoked | same |
| TS-05 | Unknown token | `INVALID_REFRESH_TOKEN` / 401 | same |
| TS-06 | Expired token | `INVALID_REFRESH_TOKEN`; row revoked | same |
| TS-07 | 10 concurrent refreshes | 1 success, 9 `REFRESH_TOKEN_RACE`; winner remains usable | same |
| TS-08 | Logout | Token revoked; refresh fails | same |
| TS-09 | Logout twice | Idempotent | same |

### Registration/login

| ID | Scenario | Expected | File |
|---|---|---|---|
| AS-01 | Register | Email lowercased, display name trimmed, password hashed, tokens issued | `auth.service.spec.ts` |
| AS-02 | No display name | Defaults to email local part | same |
| AS-03 | Register | `user.registered` event with correlation id | same |
| AS-04 | Duplicate email (case-insensitive) | `EMAIL_ALREADY_REGISTERED` / 409 | same |
| AS-05 | Invalid email | `VALIDATION_FAILED` | same |
| AS-06 | Password < 8 / > 128 | `WEAK_PASSWORD` / 422 | same |
| AS-07 | Welcome event publish fails | Registration still succeeds (logged) | same |
| AS-08 | Valid login | New token pair | same |
| AS-09 | Unknown email vs wrong password | Identical code/message; unknown email runs a dummy hash verification | same |
| AS-10 | Refresh | Delegates to rotation | same |
| AS-11 | Logout then refresh | `REFRESH_TOKEN_REUSED` | same |
| AS-12 | Two accounts | Independent token families | same |

## 7. Notification (`apps/notification`)

### Handler

| ID | Scenario | Expected | File |
|---|---|---|---|
| NH-01 | `booking.created` | One email, correct recipient/subject/local time/booking id | `notification.handler.spec.ts` |
| NH-02 | Same event twice | Second is `duplicate`, one email | same |
| NH-03 | Two concurrent deliveries | One `sent`, one `duplicate`, one email | same |
| NH-04 | SMTP fails once | `RetryableNotificationError`; record `FAILED`; retry sends | same |
| NH-05 | SMTP always fails | Attempts increment; `NotificationExhaustedError`; no email | same |
| NH-06 | Null / `{}` / unknown type / version 2 | `PoisonMessageError`, no records | same |
| NH-07 | Missing required field | `PoisonMessageError` | same |
| NH-08 | Invalid email | `PoisonMessageError` | same |
| NH-09 | Invalid timestamp | `PoisonMessageError` before creating a record | same |
| NH-10 | HTML metacharacters | Escaped in `html` | same |
| NH-11 | `user.registered` | Welcome email | same |
| NH-12 | `booking.cancelled` | Cancellation subject + reason | same |
| NH-13 | `booking.rescheduled` | Old and new times | same |

### Consumer

| ID | Scenario | Expected | File |
|---|---|---|---|
| NC-01 | Success | Ack once, no nack | `notification.consumer.spec.ts` |
| NC-02 | Duplicate | Ack as success | same |
| NC-03 | Retryable failure | Nack(false), no DLQ record | same |
| NC-04 | Poison | DLQ record, then ack (no hot loop) | same |
| NC-05 | Exhausted | DLQ record, then ack | same |

### Templates

| ID | Scenario | Expected | File |
|---|---|---|---|
| TR-01 | Same-day range | Local time range, timezone abbreviation | `template-email.renderer.spec.ts` |
| TR-02 | DST fall back | Different offsets before/after | same |
| TR-03 | Cross-midnight range | Both dates rendered | same |
| TR-04 | Invalid timestamp | `PoisonMessageError` | same |
| TR-05 | HTML escaping | `&lt;`, `&quot;`, `&#39;`, `&amp;` | same |
| TR-06 | Unsupported event | `PoisonMessageError` | same |
| TR-07 | All event types | Non-empty subject/text/html | same |

## 8. Gateway (`apps/gateway`)

### JWT guard

| ID | Scenario | Expected | File |
|---|---|---|---|
| JG-01 | `@Public()` | Allowed without token | `jwt-auth.guard.spec.ts` |
| JG-02 | No header | 401 | same |
| JG-03 | Basic auth scheme | 401 | same |
| JG-04 | Valid RS256 token | Allowed; claims attached to request | same |
| JG-05 | Expired | 401 | same |
| JG-06 | Signed by another key | 401 | same |
| JG-07 | Wrong issuer | 401 | same |
| JG-08 | Wrong audience | 401 | same |
| JG-09 | `typ: refresh` | 401 | same |
| JG-10 | Public key missing | Fail closed (401) | same |

### Roles and errors

| ID | Scenario | Expected | File |
|---|---|---|---|
| RG-01 | No metadata | Allowed | `roles.guard.spec.ts` |
| RG-02 | Admin route, admin | Allowed | same |
| RG-03 | Admin route, user | 403 | same |
| RG-04 | Admin route, no user | 401 | same |
| AF-01 | `DomainError` | Status/code/details preserved | `all-exceptions.filter.spec.ts` |
| AF-02 | RPC domain payload | HTTP status restored | same |
| AF-03 | Unparseable RPC error | 502 `BAD_GATEWAY` | same |
| AF-04 | Validation array | Joined message + `details.errors` | same |
| AF-05 | `HttpException` | Stable code | same |
| AF-06 | Unknown error | 500 generic, no internal message | same |
| AF-07 | No request correlation id | ALS fallback | same |
| RPC-01 | Normal response | Resolved | `rpc.spec.ts` |
| RPC-02 | RPC error | Propagated unchanged | same |
| RPC-03 | No response | 504 after timeout | same |

### HTTP e2e

| ID | Scenario | Expected | File |
|---|---|---|---|
| HTTP-01 | `POST /auth/register` | 201, public, correlation forwarded | `test/e2e/gateway.e2e-spec.ts` |
| HTTP-02 | `POST /bookings` no token | 401, no RPC call | same |
| HTTP-03 | Expired token | 401 | same |
| HTTP-04 | Valid token | 201; `userId`/`email` from token | same |
| HTTP-05 | `Idempotency-Key` | Forwarded | same |
| HTTP-06 | Body contains `userId` | 400 whitelist rejection, no RPC call | same |
| HTTP-07 | RPC conflict | 409 `BOOKING_CONFLICT` | same |
| HTTP-08 | `GET /bookings/me` | Forwarded with token subject | same |
| HTTP-09 | Availability date validation | 200 valid / 400 invalid | same |
| HTTP-10 | `POST /resources` | 403 for user, 201 for admin | same |
| HTTP-11 | Reschedule | Path/body/identity forwarded | same |
| HTTP-12 | Cancel with reason | Forwarded | same |
| HTTP-13 | Custom correlation id | Echoed + forwarded | same |
| HTTP-14 | Refresh | Public | same |
| HTTP-15 | Unexpected failure | 500 generic; secret absent from body | same |
| HTTP-16 | `/health` | 200 public | same |
| HTTP-17 | Refresh from the httpOnly cookie | 200 without a body token; new cookie set | same |
| HTTP-18 | Refresh without cookie or body | 401, no RPC call | same |
| HTTP-19 | `/auth/me` | Current claims returned | same |
| HTTP-20 | Logout | Clears the refresh cookie | same |
| HTTP-21 | Admin bookings | 403 for a user, 200 for an admin | same |
| HTTP-22 | Admin resource update/deactivate | 200, active flag changes | same |

### Full flow + wiring

| ID | Scenario | Expected | File |
|---|---|---|---|
| FLOW-01 | Create booking | Event only after relay, one confirmation email | `test/e2e/booking-notification.e2e-spec.ts` |
| FLOW-02 | Duplicate broker delivery | One email, both acks | same |
| FLOW-03 | Cancel | Cancellation email with reason | same |
| FLOW-04 | Reschedule | Email contains old and new times | same |
| FLOW-05 | Rejected booking | No email | same |
| FLOW-06 | Relay rerun | No duplicate publish | same |
| FLOW-07 | Poison event | DLQ record; booking survives | same |
| FLOW-08 | Two non-overlapping slots | Two bookings, two emails | same |
| WIRE-01 | AuthModule | Boots, registers, issues verifiable RS256 token | `test/e2e/modules.e2e-spec.ts` |
| WIRE-02 | BookingModule | Boots with seeded resources and in-memory store | same |
| WIRE-03 | NotificationModule | Boots with handler/consumer | same |

## 9. PostgreSQL integration (`test/integration`)

| ID | Scenario | Expected | File |
|---|---|---|---|
| DB-01 | 20 concurrent inserts, same range | 1 commit, 19 `BookingConflictError`, 1 outbox row | `postgres-booking.int-spec.ts` |
| DB-02 | 10 concurrent same-key retries | One id, one booking, one event | same |
| DB-03 | Overlap insert with outbox | Transaction rollback; no outbox row | same |
| DB-04 | Adjacent ranges | Both accepted | same |
| DB-05 | Overlap queries at boundaries | `[start, end)` semantics | same |
| DB-06 | Update into another booking | Rejected; original row unchanged; no event | same |
| DB-07 | Two relays claim concurrently | Disjoint sets, each row claimed once, none left pending after publish | same |
| DB-08 | Same key, different users | Two bookings | same |

## 10. Error-code contract

| Code | HTTP | Used when |
|---|---:|---|
| `VALIDATION_FAILED` | 422 / 400 at the edge | Bad input, unaligned slot, past date, cross-day range |
| `NOT_FOUND` | 404 | Resource/booking missing |
| `FORBIDDEN` | 403 | Not owner and not admin |
| `BOOKING_CONFLICT` | 409 | Database exclusion violation (race) |
| `SLOT_UNAVAILABLE` | 409 | Availability check rejected the range |
| `INVALID_BOOKING_STATUS` | 409 | Cancel/reschedule of a non-confirmed booking |
| `CANCELLATION_CUTOFF_PASSED` | 422 | Within 2 h of start |
| `RESOURCE_INACTIVE` | 409 | Inactive resource |
| `EMAIL_ALREADY_REGISTERED` | 409 | Duplicate account |
| `INVALID_CREDENTIALS` | 401 | Unknown email or wrong password (identical response) |
| `WEAK_PASSWORD` | 422 | Length outside 8–128 |
| `INVALID_REFRESH_TOKEN` | 401 | Unknown/expired refresh token |
| `REFRESH_TOKEN_REUSED` | 401 | Replay of a rotated token; family revoked |
| `REFRESH_TOKEN_RACE` | 409 | Legitimate concurrent rotation |
| `UNAUTHORIZED` | 401 | Missing/invalid access token |
| `BAD_GATEWAY` | 502 | Malformed upstream RPC failure |
| `GATEWAY_TIMEOUT` | 504 | RPC exceeded 5 s |
| `INTERNAL_ERROR` | 500 | Unexpected, details withheld |

## 11. Coverage and gaps

All-project coverage (with `TEST_DATABASE_URL` set): **90.75% statements / 78.95% branches / 85.10% functions / 92.32% lines**. Unit-only coverage is lower because `PostgresBookingStore`, controllers, and module bootstrapping are exercised by the e2e/integration projects, not the unit project.

Deliberately not covered by automated tests:

- Real RabbitMQ declaration/redelivery (topology is supplied as code + Compose definitions; consumer semantics are unit-tested against a fake context).
- Real SMTP delivery and Mailpit inspection (the `Mailer` port is tested with a recording fake).
- Prisma/TypeORM adapters for auth and notification.
- Browser/UI behaviour.

## 12. Conventions for new tests

1. Put a test at the lowest layer that can observe the behaviour.
2. Inject `FixedClock`; never sleep or depend on the wall clock.
3. Assert business error codes (`DomainError.code`), not HTTP text, in service tests.
4. For an HTTP contract, assert status, code, identity injection, and that no RPC happened on rejection.
5. For a database guarantee, use `Promise.allSettled` and assert the distribution, not just "one request failed".
6. Every retry/dedupe test must assert the number of side effects (emails, events), not only the final status.


