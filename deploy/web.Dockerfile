FROM node:24-alpine AS build
WORKDIR /repo
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile --filter "@stillmine/web..."
ARG VITE_API=https://api.stillmine.xyz
ENV VITE_API=$VITE_API
RUN pnpm --filter @stillmine/web build

FROM caddy:2-alpine
COPY deploy/web.Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/apps/web/dist /srv
USER 1000
EXPOSE 8080
