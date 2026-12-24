import { createHash } from 'node:crypto'
import { upgradeWebSocket } from '@hono/node-server'
import { isAddress } from '@stillmine/core/address'
import { NETWORKS, type NetworkId, TIME } from '@stillmine/core/config'
import type { Job } from '@stillmine/core/flow'
import { type Home, readHistory, readHome } from '@stillmine/core/read/home'
import { type Context, Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { cors } from 'hono/cors'
import { reportOf } from './carry/jobs.ts'
import { live } from './live.ts'
import { type Served, serveNetwork } from './network.ts'
import { recordPermissions } from './permissions.ts'
import { settings } from './settings.ts'
import { jobs, permissions } from './store.ts'

/** The website and the extension. A phone app sends no origin, so it isn't affected. */
const LOCAL = 'http://localhost:5180,chrome-extension://nbkeldmmoioljpbelimaohigkcebomcb'
const ORIGINS = (process.env.ORIGINS ?? LOCAL).split(',')

export const app = new Hono()

app.use(cors({ origin: ORIGINS, maxAge: 86_400 }))
app.use(async (c, next) => {
  await next()
  // This address shares its parent with the wallet, so a browser would let it ask for the wallet's passkey. It never may.
  c.header('Permissions-Policy', 'publickey-credentials-get=(), publickey-credentials-create=()')
  c.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'")
  c.header('X-Content-Type-Options', 'nosniff')
})
app.onError((e, c) => {
  console.error(JSON.stringify({ at: 'error', path: c.req.path, message: e.message }))
  return c.json({ error: 'server' }, 500)
})

// Both networks, open or not: a permission can live for half a year, so the sooner this starts the better.
for (const network of Object.values(NETWORKS)) void recordPermissions(network)

const served = new Map<NetworkId, Served>(settings.map((s) => [s.network, serveNetwork(s)]))

/** Which networks we can carry actions on right now. The wallet says so before anyone presses anything. */
app.get('/health', (c) =>
  c.json({
    ok: true,
    commit: process.env.SOURCE_COMMIT ?? 'local',
    networks: Object.fromEntries([...served].map(([id, s]) => [id, s.ready])),
  }),
)

/** The largest thing we take: a new wallet's protection, with a safe for each of its keys. */
const body = bodyLimit({ maxSize: 200_000 })
const json = async <T>(c: Context): Promise<Partial<T>> => (await c.req.json().catch(() => null)) ?? {}
const text = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= max
const texts = (v: unknown, count: number, max: number): v is string[] =>
  Array.isArray(v) && v.length <= count && v.every((x) => text(x, max))
const on = (c: Context) => served.get(c.req.param('network') as NetworkId)
/** Enough to count someone's new wallets, never enough to say who they are. */
const visitor = (c: Context) =>
  createHash('sha256')
    .update(`${settings[0]?.secret} ${c.req.header('x-real-ip') ?? 'local'}`)
    .digest('hex')
    .slice(0, 16)
const NOT_HERE = { type: 'refused', public: false, reason: { code: 'busy' } } as const

app.post('/:network/actions', body, async (c) => {
  const s = on(c)
  if (!s?.ready) return c.json(NOT_HERE, 503)
  const j = await json<Job>(c)
  if (!text(j.id, 32) || !text(j.call, 100_000) || !texts(j.approvals, 2, 30_000) || !j.proof)
    return c.json({ error: 'shape' }, 400)
  return c.json(await s.jobs.take({ ...(j as Job), network: c.req.param('network') as NetworkId }))
})
app.get('/:network/actions/:id', (c) => {
  const r = jobs.get(c.req.param('network') as NetworkId, c.req.param('id'))
  return r ? c.json(reportOf(r)) : c.json({ error: 'unknown' }, 404)
})
app.post('/:network/wallets', body, async (c) => {
  const s = on(c)
  if (!s?.ready) return c.json({ ok: false, reason: { code: 'busy' } }, 503)
  const { owner, first } = await json<{ owner: string; first: string }>(c)
  if (!text(owner, 56) || !text(first, 64)) return c.json({ error: 'shape' }, 400)
  return c.json(await s.wallets.open({ owner, first, visitor: visitor(c) }))
})
/** Everyone this address has let take its coins, as far as we've written it down. Whether it still works isn't ours to say. */
app.get('/:network/permissions/:address', (c) => {
  const network = NETWORKS[c.req.param('network') as NetworkId]
  const address = c.req.param('address')
  if (!network || !isAddress(address)) return c.json({ error: 'address' }, 400)
  return c.json({
    given: permissions.of(network.id, address),
    guards: jobs.guards(network.id, address),
    since: permissions.read(network.id)?.first,
  })
})
app.post('/:network/lock', body, async (c) => {
  const s = on(c)
  if (!s?.ready) return c.json({ ok: false, reason: { code: 'busy' } }, 503)
  const { guard, lock, renewals } = await json<{ guard: string; lock: string; renewals: string[] }>(c)
  if (!text(guard, 56) || !text(lock, 20_000) || !texts(renewals, 4, 20_000))
    return c.json({ error: 'shape' }, 400)
  return c.json(await s.wallets.lock({ guard, lock, renewals }))
})
app.post('/:network/test-money', body, async (c) => {
  const s = on(c)
  if (!s?.money || !s.ready) return c.json({ ok: false, reason: { code: 'not-allowed' } }, 404)
  const { address } = await json<{ address: string }>(c)
  return text(address, 56) ? c.json(await s.money.give(address)) : c.json({ error: 'shape' }, 400)
})

/** One answer per address at a time, shared by everyone who asks within a block. */
const homes = new Map<string, { at: number; answer: Promise<Home> }>()
app.get('/:network/home/:address', async (c) => {
  const network = NETWORKS[c.req.param('network') as NetworkId]
  const address = c.req.param('address')
  if (!network || !isAddress(address)) return c.json({ error: 'address' }, 400)
  const name = `${network.id} ${address}`
  const kept = homes.get(name)
  // Someone whose own payment just landed asks for at least that block.
  const least = Number(c.req.query('from') ?? 0)
  if (kept && Date.now() - kept.at < 1_500 && (await kept.answer.catch(() => undefined))?.block)
    if (((await kept.answer).block ?? 0) >= least) return c.json(await kept.answer)
  const answer = readHome(network, address)
  homes.set(name, { at: Date.now(), answer })
  if (homes.size > 2_000) homes.delete(homes.keys().next().value as string)
  answer.catch(() => homes.delete(name))
  return c.json(await answer)
})
app.get('/:network/history/:address', async (c) => {
  const network = NETWORKS[c.req.param('network') as NetworkId]
  const before = c.req.query('before')
  if (!network || !isAddress(c.req.param('address')) || (before && !/^\d{1,20}$/.test(before)))
    return c.json({ error: 'address' }, 400)
  return c.json(await readHistory(network, c.req.param('address'), before))
})

app.get(
  '/live',
  upgradeWebSocket(() => ({
    onMessage(e, ws) {
      if (typeof e.data !== 'string') return
      try {
        const m = JSON.parse(e.data) as { watch?: unknown }
        if (m.watch) for (const n of live.watch(ws, m.watch)) served.get(n)?.blocks.wake()
        // Said back to anything, so a phone notices a dead line and a browser keeps its background awake.
        ws.send('{"type":"here"}')
      } catch {
        ws.close(1003)
      }
    },
    onClose: (_, ws) => live.leave(ws),
    onError: (_, ws) => live.leave(ws),
  })),
)

/** How long our server waits for Stellar. The app times the whole trip and compares. */
app.get('/trip/:network', async (c) => {
  const network = NETWORKS[c.req.param('network') as NetworkId]
  if (!network) return c.json({ error: 'network' }, 404)
  const start = performance.now()
  const r = await fetch(network.rpc[0] as string, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getLatestLedger' }),
    signal: AbortSignal.timeout(TIME.request),
  })
  const { result } = (await r.json()) as { result?: { sequence: number } }
  return c.json({ block: result?.sequence, ms: Math.round(performance.now() - start) })
})

interface Proof {
  surface: string
  did: string
  passkey: string
  signing: string
  sealing: string
  ms: number
}
const isProof = (v: Partial<Proof> | null): v is Proof =>
  !!v &&
  text(v.surface, 60) &&
  (v.did === 'made' || v.did === 'read') &&
  text(v.passkey, 8) &&
  /^[0-9a-f]{4} [0-9a-f]{4} [0-9a-f]{4}$/.test(v.signing ?? '') &&
  /^[0-9a-f]{4} [0-9a-f]{4} [0-9a-f]{4}$/.test(v.sealing ?? '') &&
  typeof v.ms === 'number'

/** The last results of the passkey check from every device. Public letters only, kept until the next restart. */
const proofs: (Proof & { at: string })[] = []

app.get('/proof', (c) => c.json(proofs))
app.post('/proof', bodyLimit({ maxSize: 1_024 }), async (c) => {
  const v = (await c.req.json().catch(() => null)) as Partial<Proof> | null
  if (!isProof(v)) return c.json({ error: 'shape' }, 400)
  const { surface, did, passkey, signing, sealing, ms } = v
  const row = { at: new Date().toISOString(), surface, did, passkey, signing, sealing, ms }
  proofs.unshift(row)
  proofs.length = Math.min(proofs.length, 100)
  console.log(JSON.stringify({ ...row, at: 'proof', time: row.at }))
  return c.json({ ok: true })
})
