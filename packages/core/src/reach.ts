/**
 * Asking places we didn't choose: a server someone typed in, or the site behind `ada*example.com`. A page of ours may
 * only talk to the places in its own list, so on the web these go through a small separate page that holds nothing.
 */
import { NETWORKS, type Network, type NetworkId, REACHES } from './config/index.ts'

export type Reach = (url: string, init?: RequestInit) => Promise<Response>

let outside: Reach = (url, init) => fetch(url, init)
/** Set once, by the app, before anything is asked. */
export const reachWith = (r: Reach) => {
  outside = r
}
const ours = new Set(REACHES.map((r) => new URL(r).origin))
export const reach: Reach = (url, init) =>
  ours.has(new URL(url).origin) ? fetch(url, init) : outside(url, init)

/** Someone's own servers, for reading and sending. */
export interface Servers {
  horizon: string
  rpc: string
}
const own = new Map<NetworkId, Servers>()
export function setServers(network: NetworkId, s?: Servers) {
  if (s) own.set(network, s)
  else own.delete(network)
}
export const hasOwnServers = (network: NetworkId) => own.has(network)
/**
 * The network as this person reaches it. Only for reading and sending. What decides that a payment failed, or that a
 * wallet is safe, always asks the public servers: a server that lies could make someone pay twice.
 */
export function placeOf(network: NetworkId): Network {
  const s = own.get(network)
  return s ? { ...NETWORKS[network], horizon: s.horizon, rpc: [s.rpc] } : NETWORKS[network]
}

export type ServerProblem = 'not-a-link' | 'no-answer' | 'other-network' | 'not-the-same'

const link = (text: string) => {
  try {
    const u = new URL(text.trim())
    const here = u.hostname === 'localhost' || u.hostname === '127.0.0.1'
    return u.protocol === 'https:' || (here && u.protocol === 'http:') ? u.href.replace(/\/$/, '') : undefined
  } catch {
    return undefined
  }
}

/** Asks both which network they're on. They have to agree, and it has to be one where our guard is. */
export async function checkServers(
  typed: Servers,
): Promise<{ network: NetworkId; servers: Servers } | ServerProblem> {
  const [horizon, rpc] = [link(typed.horizon), link(typed.rpc)]
  if (!horizon || !rpc) return 'not-a-link'
  const [a, b] = await Promise.all([
    reach(`${horizon}/`, { headers: { accept: 'application/json' } })
      .then((r) => r.json() as Promise<{ network_passphrase?: string }>)
      .then((r) => r.network_passphrase)
      .catch(() => undefined),
    reach(rpc, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"jsonrpc":"2.0","id":1,"method":"getNetwork"}',
    })
      .then((r) => r.json() as Promise<{ result?: { passphrase?: string } }>)
      .then((r) => r.result?.passphrase)
      .catch(() => undefined),
  ])
  if (!a || !b) return 'no-answer'
  if (a !== b) return 'not-the-same'
  const network = (Object.keys(NETWORKS) as NetworkId[]).find((n) => NETWORKS[n].passphrase === a)
  return network ? { network, servers: { horizon, rpc } } : 'other-network'
}

const LARGEST = 100_000
/** A small public page, as text. For the settings file of a site, and what it answers about a name. */
export async function readOutside(url: string): Promise<string> {
  const stop = AbortSignal.timeout(10_000)
  const r = await reach(url, { signal: stop, credentials: 'omit', referrerPolicy: 'no-referrer' })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  const text = await r.text()
  if (text.length > LARGEST) throw new Error('Too long')
  return text
}
