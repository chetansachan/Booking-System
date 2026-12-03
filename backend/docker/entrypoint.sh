#!/bin/bash
set -uo pipefail

# Single-container deployment for the booking platform. Render's free tier does
# not offer RabbitMQ or private services, so the broker and every NestJS app run
# side by side in this image. Process supervision is deliberately minimal: if
# any app dies the container exits and Render restarts it.
export HOME=/var/lib/rabbitmq
export RABBITMQ_MNESIA_DIR=/var/lib/rabbitmq/mnesia
export RABBITMQ_LOG_BASE=/var/lib/rabbitmq/log
export RABBITMQ_LOGS=-
export RABBITMQ_SASL_LOGS=-

echo "boot: uid=$(id -u) host=$(hostname)"
mkdir -p "${RABBITMQ_MNESIA_DIR}" "${RABBITMQ_LOG_BASE}"
chown -R rabbitmq:rabbitmq /var/lib/rabbitmq || echo "boot: chown failed"

echo "starting rabbitmq"
rabbitmq-server &
RABBIT_PID=$!

READY=0
for i in $(seq 1 90); do
  if rabbitmq-diagnostics -q ping >/dev/null 2>&1; then
    echo "rabbitmq ready after ${i}s"
    READY=1
    break
  fi
  if ! kill -0 "${RABBIT_PID}" 2>/dev/null; then
    echo "rabbitmq exited during startup" >&2
    wait "${RABBIT_PID}" || echo "rabbitmq exit status $?" >&2
    for f in "${RABBITMQ_LOG_BASE}"/*.log; do
      [ -f "$f" ] && tail -n 40 "$f"
    done
    exit 1
  fi
  sleep 1
done

if [ "${READY}" -ne 1 ]; then
  echo "rabbitmq did not become ready" >&2
  exit 1
fi

echo "provisioning database"
node docker/bootstrap-db.js || exit 1

echo "starting services"
node dist/apps/auth/src/main.js &
AUTH_PID=$!
node dist/apps/booking/src/main.js &
BOOKING_PID=$!
node dist/apps/notification/src/main.js &
NOTIFICATION_PID=$!
PORT="${PORT:-10000}" node dist/apps/gateway/src/main.js &
GATEWAY_PID=$!

shutdown() {
  echo "shutting down"
  kill "${GATEWAY_PID}" "${BOOKING_PID}" "${AUTH_PID}" "${NOTIFICATION_PID}" 2>/dev/null || true
  wait "${GATEWAY_PID}" "${BOOKING_PID}" "${AUTH_PID}" "${NOTIFICATION_PID}" 2>/dev/null || true
  kill "${RABBIT_PID}" 2>/dev/null || true
  exit 0
}
trap shutdown TERM INT

# wait -n returns as soon as one child exits, so a crashed service takes the
# container down instead of leaving a half-broken platform running.
wait -n
STATUS=$?
echo "a service exited with status ${STATUS}" >&2
shutdown
