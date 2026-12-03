# syntax=docker/dockerfile:1.7
#
# Root build recipe for free-tier hosting on Render. The whole platform runs in
# one container because Render's free plan offers no managed RabbitMQ and no
# private services: the broker, gateway, auth, booking and notification share
# this image (see backend/docker/entrypoint.sh).
#
#   docker build -t booking-platform:allinone .

FROM node:22-alpine AS build
WORKDIR /app
COPY backend/package.json backend/package-lock.json ./
RUN npm ci
COPY backend/tsconfig.json backend/tsconfig.build.json ./
COPY backend/apps ./apps
COPY backend/libs ./libs
RUN npm run build

FROM node:22-alpine AS runtime
RUN apk add --no-cache bash rabbitmq-server su-exec
WORKDIR /app
ENV NODE_ENV=production

COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev

COPY --from=build /app/dist ./dist
COPY backend/apps/booking/sql ./sql
COPY backend/docker/bootstrap-db.js ./docker/bootstrap-db.js
COPY backend/docker/entrypoint.sh ./docker/entrypoint.sh
COPY backend/docker/rabbitmq-free.conf /etc/rabbitmq/rabbitmq.conf
RUN sed -i 's/\r$//' ./docker/entrypoint.sh ./docker/bootstrap-db.js && chmod +x ./docker/entrypoint.sh

EXPOSE 10000
CMD ["bash", "docker/entrypoint.sh"]
