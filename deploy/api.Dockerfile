FROM node:24-alpine AS build
WORKDIR /repo
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile --filter "@stillmine/api..."
RUN pnpm --filter @stillmine/api build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8787
COPY --from=build /repo/apps/api/dist/index.js ./index.js
USER node
EXPOSE 8787
CMD ["node", "--max-old-space-size=384", "index.js"]
