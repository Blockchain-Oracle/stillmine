FROM node:24-alpine AS build
WORKDIR /repo
RUN corepack enable
ENV NEXT_TELEMETRY_DISABLED=1
COPY . .
RUN pnpm install --frozen-lockfile --filter "@stillmine/docs..."
RUN pnpm --filter @stillmine/docs build

FROM caddy:2-alpine
COPY deploy/docs.Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/apps/docs/out /srv
USER 1000
EXPOSE 8080
