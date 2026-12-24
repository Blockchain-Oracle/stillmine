import { serve } from '@hono/node-server'
import { app } from './app.ts'

const port = Number(process.env.PORT ?? 8787)
const server = serve({ fetch: app.fetch, port }, () => console.log(JSON.stringify({ at: 'start', port })))

for (const signal of ['SIGTERM', 'SIGINT'] as const)
  process.once(signal, () => {
    server.close(() => process.exit(0))
    // A phone holding a connection open must not hold up a new version.
    setTimeout(() => process.exit(0), 8_000).unref()
  })
