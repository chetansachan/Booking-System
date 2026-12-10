-- Booking service schema.
-- The exclusion constraint is the authority on double-booking: application
-- checks race, the database does not.

-- This file is applied on every container boot, so it must be idempotent:
-- dropping the tables here would erase every booking on each deploy.
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE IF NOT EXISTS bookings (
  id              uuid PRIMARY KEY,
  user_id         text NOT NULL,
  user_email      text NOT NULL,
  resource_id     text NOT NULL,
  resource_name   text NOT NULL,
  start_at        timestamptz NOT NULL,
  end_at          timestamptz NOT NULL,
  status          text NOT NULL CHECK (status IN ('CONFIRMED', 'CANCELLED', 'COMPLETED')),
  idempotency_key text,
  created_at      timestamptz NOT NULL,
  cancelled_at    timestamptz,
  cancel_reason   text,
  CONSTRAINT bookings_time_valid CHECK (end_at > start_at),
  CONSTRAINT no_overlapping_bookings EXCLUDE USING gist (
    resource_id WITH =,
    tstzrange(start_at, end_at, '[)') WITH &&
  ) WHERE (status = 'CONFIRMED')
);

CREATE UNIQUE INDEX IF NOT EXISTS bookings_idempotency_uq
  ON bookings (user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS bookings_resource_range_idx
  ON bookings (resource_id, start_at, end_at)
  WHERE status = 'CONFIRMED';

CREATE INDEX IF NOT EXISTS bookings_user_idx ON bookings (user_id, start_at DESC);

CREATE TABLE IF NOT EXISTS outbox_events (
  id              uuid PRIMARY KEY,
  type            text NOT NULL,
  payload         jsonb NOT NULL,
  status          text NOT NULL DEFAULT 'PENDING'
                  CHECK (status IN ('PENDING', 'PUBLISHED', 'DEAD')),
  attempts        integer NOT NULL DEFAULT 0,
  last_error      text,
  created_at      timestamptz NOT NULL,
  published_at    timestamptz,
  next_attempt_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS outbox_due_idx ON outbox_events (status, next_attempt_at, created_at);
