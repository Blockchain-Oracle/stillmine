import { serve } from '@hono/node-server'
import { WebSocketServer } from 'ws'
import { app } from './app.ts'
import { log } from './log.ts'
import { watchMarket } from './market/watch.ts'
import { closePhones } from './phone/store.ts'
import { close } from './store.ts'

const port = Number(process.env.PORT ?? 8787)
/** A wallet only ever says which addresses it shows and which rounds it's in. Anything longer isn't from us. */
const socket = new WebSocketServer({ noServer: true, maxPayload: 8_192 })
const server = serve({ fetch: app.fetch, port, websocket: { server: socket } }, () => log('start', { port }))
// A line on which nothing moves any more isn't kept open for them. The live ones have a pulse of their own.
if ('setTimeout' in server) server.setTimeout(120_000)

/** Ones that haven't answered since the last time. A phone that lost its connection never says goodbye. */
const silent = new WeakSet<object>()
socket.on('connection', (line) => line.on('pong', () => silent.delete(line)))
setInterval(() => {
  for (const line of socket.clients)
    if (silent.has(line)) line.terminate()
    else {
      silent.add(line)
      line.ping()
    }
}, 30_000).unref()

const endMarket = watchMarket()
for (const signal of ['SIGTERM', 'SIGINT'] as const)
  process.once(signal, () => {
    endMarket()
    const end = () => {
      close()
      closePhones()
      process.exit(0)
    }
    for (const line of socket.clients) line.close(1012)
    server.close(end)
    // A phone holding a connection open must not hold up a new version.
    setTimeout(end, 8_000).unref()
  })
