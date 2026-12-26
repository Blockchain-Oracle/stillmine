FROM node:24-alpine AS build
WORKDIR /repo
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile --filter "@stillmine/web..." --filter "@stillmine/extension..."
ARG VITE_API=https://api.stillmine.xyz
ENV VITE_API=$VITE_API
RUN pnpm --filter @stillmine/web build
RUN pnpm --filter @stillmine/extension zip

FROM caddy:2-alpine
COPY deploy/web.Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/apps/web/dist /srv
# For whoever doesn't want to wait for the Chrome store.
COPY --from=build /repo/apps/extension/.output/stillmine-extension.zip /srv/stillmine-extension.zip
USER 1000
EXPOSE 8080
