import { NETWORKS, type NetworkId, TIME } from '@stillmine/core/config'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { cors } from 'hono/cors'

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

app.get('/health', (c) => c.json({ ok: true, commit: process.env.SOURCE_COMMIT ?? 'local' }))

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
const text = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= max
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
