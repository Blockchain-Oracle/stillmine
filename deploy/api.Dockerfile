FROM node:24-alpine AS build
WORKDIR /repo
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile --filter "@stillmine/api..."
RUN pnpm --filter @stillmine/api build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8787 DATA=/data/stillmine.db
# The server, and beside it the programs it starts: one reads the market, one counts once a week who holds what, and one
# draws the picture of a shared link, with its letters.
COPY --from=build /repo/apps/api/dist ./
# Everything it has promised to send is written here first. Mount a disk on it, or a new version forgets.
RUN mkdir /data && chown node:node /data
VOLUME /data
USER node
EXPOSE 8787
CMD ["node", "--max-old-space-size=384", "index.js"]
