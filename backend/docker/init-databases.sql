-- Runs against the default database (booking_db), before the booking schema.
-- Each service owns its own database; only the booking service has a SQL
-- adapter wired in this reference implementation.
CREATE DATABASE auth_db;
CREATE DATABASE notification_db;
