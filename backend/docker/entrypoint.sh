#!/bin/bash
set -uo pipefail

# Single-container deployment for the booking platform. Render's free tier does
# not offer RabbitMQ or private services, so the broker and every NestJS app run
# side by side in this image.
export HOME=/var/lib/rabbitmq
export RABBITMQ_MNESIA_DIR=/var/lib/rabbitmq/mnesia
export RABBITMQ_LOG_BASE=/var/lib/rabbitmq/log
export RABBITMQ_LOGS=/var/lib/rabbitmq/log/rabbit.log
export RABBITMQ_SASL_LOGS=/var/lib/rabbitmq/log/sasl.log

echo "boot: uid=$(id -u) host=$(hostname) cpus=$(nproc)"
mkdir -p "${RABBITMQ_MNESIA_DIR}" "${RABBITMQ_LOG_BASE}" /var/log/rabbitmq
chown -R rabbitmq:rabbitmq /var/lib/rabbitmq /var/log/rabbitmq || echo "boot: chown failed"

echo "starting rabbitmq"
su-exec rabbitmq rabbitmq-server > /var/lib/rabbitmq/log/console.log 2>&1 &
RABBIT_PID=$!

# Wait for the AMQP listener itself. rabbitmq-diagnostics can hang while the
# node is still booting, so probe the socket the Node apps will actually use.
READY=0
for i in $(seq 1 120); do
  if (exec 3<>/dev/tcp/127.0.0.1/5672) 2>/dev/null; then
    exec 3<&- 3>&- 2>/dev/null
    echo "rabbitmq amqp ready after ${i}s"
    READY=1
    break
  fi
  if ! kill -0 "${RABBIT_PID}" 2>/dev/null; then
    echo "rabbitmq exited during startup" >&2
    tail -n 40 /var/lib/rabbitmq/log/console.log "${RABBITMQ_LOGS}" 2>/dev/null || true
    exit 1
  fi
  sleep 1
done

if [ "${READY}" -ne 1 ]; then
  echo "rabbitmq amqp listener did not come up" >&2
  tail -n 60 "${RABBITMQ_LOGS}" 2>/dev/null || true
  exit 1
fi

echo "provisioning database"
node docker/bootstrap-db.js || exit 1

echo "starting consumers"
node dist/apps/auth/src/main.js &
AUTH_PID=$!
node dist/apps/booking/src/main.js &
BOOKING_PID=$!
node dist/apps/notification/src/main.js &
NOTIFICATION_PID=$!

# Give the consumers a moment to bind their queues so the gateway's first calls
# are not rejected while the queue handshake is still in flight.
sleep 8

echo "starting gateway"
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

wait -n
STATUS=$?
echo "a service exited with status ${STATUS}" >&2
shutdown