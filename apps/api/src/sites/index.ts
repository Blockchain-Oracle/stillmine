/**
 * Other people's sites, for wallets that are locked. A site speaks WalletConnect, which no page can hold open for long,
 * so the line is here. We only pass on what it asks: the page reads it by itself, and what we'd say about it counts for
 * nothing. We couldn't sign it either.
 */
import { randomBytes } from 'node:crypto'
import { isAddress } from '@stillmine/core/address'
import type { NetworkId } from '@stillmine/core/config'
import type { AtSite, SiteAnswer, SiteWho } from '@stillmine/core/server'
import { log } from '../log.ts'
import { type Client, onLine, openLine } from '../phone/line.ts'
import { asks, type Site, sites } from '../phone/store.ts'
import { CHAINS, PHONES } from '../settings.ts'

/** What a site may ask for. Signing a message or a loose yes isn't in it, as nobody could say what those would do. */
export const SIGNS = 'stellar_signXDR'
export const SENDS = 'stellar_signAndSubmitXDR'
const OFFERS = [SIGNS, SENDS]

const MINUTE = 60_000
/** A code that works is answered within a second or two. */
const SILENT = 20_000
/** Somebody has to look at who it is, and decide. WalletConnect gives it five minutes. */
const DECIDE = 5 * MINUTE
/** Of all of them together. A code nobody answers is let go after a few minutes. */
const MOST = { waiting: 1_000, connected: 5_000 }
/**
 * From one internet connection: codes nobody has answered yet, and sites that are connected. Those last a week, and a
 * whole office or a phone company can sit behind one connection. The wider the net around it, the more may come from it.
 */
const EACH = { waiting: 30, connected: 100 }
const WIDER = 4
/** Sites one page may ask about at once. Nobody has more connected than their whole connection may. */
const TOGETHER = EACH.connected
const ASKS = 5
/** A site may be willing to wait for days. Nobody comes back to a request that late, and it would keep its place. */
const WAITS = 60 * MINUTE
/** A paper for one contract call is a few thousand letters. */
const LONGEST = 100_000
/** What our own signatures add to it. */
const SIGNED = LONGEST + 1_000
/** Letters kept at once. They share a file with the line to people's phones, which has to have room. */
const LETTERS = { each: 500_000, all: 40_000_000 }
/** How long a page may wait for news in one question. Anything in between cuts a line that's quiet for longer. */
const HOLD = 25_000

interface Proposal {
  id: number
  params: {
    pairingTopic: string
    proposer: { metadata: { name?: unknown; url?: unknown } }
    requiredNamespaces?: Record<string, Asks>
    optionalNamespaces?: Record<string, Asks>
  }
  verifyContext?: { verified?: { validation?: string; origin?: string; isScam?: boolean } }
}
interface Asks {
  chains?: string[]
  methods?: string[]
  events?: string[]
}

/** One that isn't connected yet. A restart forgets it, and they paste a new code. */
interface Coming {
  network: NetworkId
  owner: string
  visitor: string[]
  topic: string
  made: number
  now: AtSite
  id?: number
  gives?: { methods: string[]; events: string[] }
}

/** Whoever runs a site chose its name. It's shown as text, and never long. */
const plain = (v: unknown, most: number) =>
  String(v ?? '')
    .replace(/[^\p{L}\p{N} .&'-]/gu, '')
    .trim()
    .slice(0, most)
/** The part of a link that says whose it is, in letters that can't be mistaken for others. */
export function hostIn(url: unknown): string {
  try {
    const { protocol, host } = new URL(String(url))
    return /^https?:$/.test(protocol) && host.length <= 80 ? host : ''
  } catch {
    return ''
  }
}

export function whoIs({ params, verifyContext }: Pick<Proposal, 'params' | 'verifyContext'>): SiteWho {
  const { name, url } = params.proposer?.metadata ?? {}
  const { validation, origin, isScam } = verifyContext?.verified ?? {}
  const [says, real] = [hostIn(url), hostIn(origin)]
  return {
    name: plain(name, 40),
    says,
    // Only where the browser itself told WalletConnect where the page is.
    ...(real && validation !== 'UNKNOWN' && { real }),
    ...(isScam && { scam: true }),
  }
}

/** Whether we can be the wallet it wants, and with which of its wishes. */
export function gives(network: NetworkId, { params }: Pick<Proposal, 'params'>) {
  const [must, may] = [params.requiredNamespaces ?? {}, params.optionalNamespaces ?? {}]
  const ours = (all: Record<string, Asks>) =>
    Object.entries(all).flatMap(([k, v]) =>
      k.split(':')[0] === 'stellar' ? [{ ...v, chains: v.chains ?? (k.includes(':') ? [k] : []) }] : [],
    )
  const [needs, likes] = [ours(must), ours(may)]
  if (Object.keys(must).length !== needs.length || needs.length + likes.length === 0) return 'needs' as const
  const all = (key: keyof Asks, from = [...needs, ...likes]) => [
    ...new Set(from.flatMap((n) => n[key] ?? [])),
  ]
  const chain = CHAINS[network]
  if (!all('chains').includes(chain) || all('chains', needs).some((c) => c !== chain))
    return 'network' as const
  const methods = all('methods').filter((m) => OFFERS.includes(m))
  if (!methods.length || all('methods', needs).some((m) => !OFFERS.includes(m))) return 'needs' as const
  return { methods, events: all('events').slice(0, 10) }
}

/** Whether one more from here would be too many. `visitor`: the connection itself, then the wider nets around it. */
export function crowded(
  visitor: readonly string[],
  now: Record<keyof typeof EACH, readonly { visitor: readonly string[] }[]>,
): boolean {
  const over = (which: keyof typeof EACH) =>
    visitor.some((v, i) => now[which].filter((s) => s.visitor.includes(v)).length >= EACH[which] * WIDER ** i)
  return now.waiting.length >= MOST.waiting || over('waiting') || over('connected')
}
/**
 * With as many connected as we can hold, the one that makes room for the next: the oldest one of whoever has the most,
 * so somebody who takes up every place only loses their own. One that waits for an answer goes last among those, and
 * not never, or asking for something would be a way to stay for good.
 */
export function makesRoom<T extends Pick<Site, 'id' | 'visitor' | 'made'>>(
  all: readonly T[],
  busy: ReadonlySet<string>,
): T | undefined {
  if (all.length < MOST.connected) return undefined
  const has = new Map<string, number>()
  for (const { visitor } of all) has.set(visitor[0] ?? '', (has.get(visitor[0] ?? '') ?? 0) + 1)
  const many = (s: T) => has.get(s.visitor[0] ?? '') ?? 0
  return [...all].sort((a, b) => many(b) - many(a) || +busy.has(a.id) - +busy.has(b.id) || a.made - b.made)[0]
}

export class Sites {
  private readonly coming = new Map<string, Coming>()
  /** How often each one changed, so a page can wait for the next time. A restart counts as news. */
  private readonly count = new Map<string, number>()
  private readonly boot = Date.now()
  private readonly waiting = new Set<() => void>()
  private readonly told: (s: Site, name: string, left: number) => void
  /** `told`: takes it to a phone whose app is closed. */
  constructor(told: (s: Site, name: string, left: number) => void) {
    this.told = told
    onLine((client) => {
      client.on('session_proposal', (p) => void this.proposed(client, p as unknown as Proposal))
      client.on('session_request', (r) => void this.asked(client, r))
      client.on('session_request_expire', ({ id }) => {
        for (const site of asks.over(id)) this.drop(site, id)
      })
      client.on('session_delete', this.over)
      client.on('session_expire', this.over)
    })
  }

  /** What's connected goes on after a restart. */
  resume() {
    if (PHONES.project && sites.all().length) void openLine()
  }

  private bump(id: string) {
    this.count.set(id, this.version(id) + 1)
    for (const go of this.waiting) go()
  }
  private version = (id: string) => this.count.get(id) ?? this.boot

  /** `link`: what the site shows, or its code says. */
  async start(p: { network: NetworkId; visitor: string[]; owner: string; link: string }) {
    const topic = /^wc:([0-9a-f]{64})@2\?/.exec(p.link)?.[1]
    if (!topic || !isAddress(p.owner) || p.link.length > 1_000) return 'shape' as const
    const now = Date.now()
    for (const [id, c] of this.coming) if (now - c.made > DECIDE) this.letGo(id)
    // Pasted twice, or the page was loaded again: it's the same one.
    const [same] = [...this.coming].find(([, c]) => c.topic === topic && c.owner === p.owner) ?? []
    if (same) return { site: same }
    if (crowded(p.visitor, { waiting: [...this.coming.values()], connected: sites.all() }))
      return 'full' as const
    const id = randomBytes(16).toString('hex')
    const { network, visitor, owner } = p
    this.coming.set(id, { ...{ network, visitor, owner, topic }, made: now, now: { at: 'waiting' } })
    try {
      const client = await openLine()
      await client.pair({ uri: p.link })
    } catch (e) {
      // Used before, or its five minutes are over.
      const why = String((e as Error)?.message ?? e)
      this.coming.delete(id)
      if (/exist|expired|already/i.test(why)) return 'old' as const
      throw e
    }
    setTimeout(() => {
      if (this.coming.get(id)?.now.at === 'waiting') this.turn(id, { at: 'no', why: 'silent' })
    }, SILENT).unref()
    return { site: id }
  }
  private turn(id: string, now: AtSite) {
    const c = this.coming.get(id)
    if (!c) return
    this.coming.set(id, { ...c, now })
    this.bump(id)
  }
  /** Nobody is waiting for it anymore. */
  private letGo(id: string) {
    this.coming.delete(id)
    this.count.delete(id)
  }

  private async proposed(client: Client, p: Proposal) {
    const [id, c] = [...this.coming].find(([, x]) => x.topic === p.params.pairingTopic) ?? []
    if (!id || !c) return
    const who = whoIs(p)
    const can = who.scam ? ('scam' as const) : gives(c.network, p)
    if (typeof can === 'string') {
      this.turn(id, { at: 'no', why: can, who })
      return client.reject({ id: p.id, reason: { code: 5000, message: NO[can] } }).catch(() => undefined)
    }
    Object.assign(c, { id: p.id, gives: can })
    this.turn(id, { at: 'asks', who })
  }

  /** They pressed Connect, or didn't want to. */
  async decide(network: NetworkId, id: string, yes: boolean): Promise<'ok' | 'gone'> {
    const c = this.coming.get(id)
    if (c?.network !== network || c.now.at !== 'asks' || !c.id || !c.gives)
      return sites.get(id) ? 'ok' : 'gone'
    const client = await openLine()
    if (!yes) {
      this.letGo(id)
      await client
        .reject({ id: c.id, reason: { code: 5000, message: 'User rejected.' } })
        .catch(() => undefined)
      return 'ok'
    }
    const chain = CHAINS[network]
    const stellar = { ...c.gives, chains: [chain], accounts: [`${chain}:${c.owner}`] }
    const { topic, acknowledged } = await client.approve({ id: c.id, namespaces: { stellar } })
    const { owner, visitor, now } = c
    const old = makesRoom(sites.all(), asks.busy())
    if (old) void this.end(old.network, old.id).catch(() => undefined)
    sites.save({ ...{ id, network, owner, topic, who: now.who, visitor }, made: Date.now() })
    this.coming.delete(id)
    this.bump(id)
    log('site-connected', { network, site: now.who.real ?? now.who.says })
    await acknowledged().catch(() => undefined)
    return 'ok'
  }

  private async asked(
    client: Client,
    r: {
      id: number
      topic: string
      params: {
        chainId: string
        request: { method: string; params?: { xdr?: unknown }; expiryTimestamp?: number }
      }
    },
  ) {
    const s = sites.by(r.topic)
    if (!s) return
    const no = (code: number, message: string) =>
      client
        .respond({ topic: r.topic, response: { id: r.id, jsonrpc: '2.0', error: { code, message } } })
        .catch(() => undefined)
    const { method, params, expiryTimestamp } = r.params.request
    if (r.params.chainId !== CHAINS[s.network]) return no(5100, 'Unsupported chains.')
    if (!OFFERS.includes(method)) return no(5101, 'Unsupported methods.')
    const envelope = params?.xdr
    if (typeof envelope !== 'string' || !envelope || envelope.length > LONGEST || !Number.isSafeInteger(r.id))
      return no(-32602, 'Invalid params')
    asks.clean()
    const open = asks.of(s.id)
    if (open.some((a) => a.id === r.id)) return
    const kept = asks.letters(s.visitor[0] ?? '')
    if (open.length >= ASKS || kept.theirs + envelope.length > LETTERS.each || kept.all > LETTERS.all)
      return no(-32000, 'Answer the earlier requests first.')
    // Whoever builds the site picks this, and it may be anything.
    const wants = Number(expiryTimestamp) * 1_000 || Date.now() + DECIDE
    const until = Math.min(wants, Date.now() + WAITS)
    asks.add(s, { id: r.id, envelope, sends: method === SENDS, until })
    this.bump(s.id)
    this.told(s, s.who.real || s.who.says || s.who.name, until - Date.now())
    log('site-asks', { network: s.network, method })
  }
  private drop(site: string, id: number) {
    asks.drop(site, id)
    this.bump(site)
  }

  /** What they decided, told to the site. It stays asked until the site has it. */
  async answer(network: NetworkId, id: string, ask: number, a: SiteAnswer): Promise<'ok' | 'gone'> {
    const s = sites.get(id)
    const its = s && asks.of(id).find((x) => x.id === ask)
    if (s?.network !== network || !its || (!('no' in a) && its.sends !== 'landed' in a)) return 'gone'
    const client = await openLine()
    const say =
      'no' in a
        ? {
            error:
              a.no === 'cant' ? { code: -32000, message: CANT } : { code: 5000, message: 'User rejected.' },
          }
        : 'landed' in a
          ? { result: { status: a.landed ? 'success' : 'pending' } }
          : { result: { signedXDR: a.envelope, signerAddress: s.owner } }
    await client.respond({ topic: s.topic, response: { id: ask, jsonrpc: '2.0', ...say } })
    this.drop(id, ask)
    return 'ok'
  }

  private readonly over = ({ topic }: { topic: string }) => {
    const s = sites.by(topic)
    if (!s) return
    sites.forget(s.id)
    this.bump(s.id)
  }

  async end(network: NetworkId, id: string) {
    const s = sites.get(id)
    if (s?.network !== network) return void (this.coming.get(id)?.network === network && this.letGo(id))
    sites.forget(id)
    this.bump(id)
    const client = await openLine()
    if (client.session.keys.includes(s.topic))
      await client.disconnect({ topic: s.topic, reason: { code: 6000, message: 'User disconnected.' } })
  }

  /** Is this the web address of a site that somebody has here? */
  knows(host: string): boolean {
    const is = ({ real, says }: SiteWho) => host !== '' && (real === host || says === host)
    for (const { now } of this.coming.values()) if ('who' in now && now.who && is(now.who)) return true
    return sites.all().some((s) => is(s.who))
  }

  private at(network: NetworkId, id: string): AtSite {
    const c = this.coming.get(id)
    if (c?.network === network) return c.now
    const s = sites.get(id)
    if (s?.network !== network) return { at: 'gone' }
    const open = asks.of(id).map(({ until, ...a }) => ({ ...a, left: until - Date.now() }))
    return { at: 'here', who: s.who, owner: s.owner, asks: open }
  }

  /** How each of these stands. If the page knows that already, it hears as soon as one changes. */
  async look(network: NetworkId, ids: { id: string; seen: number }[], signal: AbortSignal) {
    const news = () => ids.some(({ id, seen }) => this.version(id) !== seen)
    if (!news())
      await new Promise<void>((go) => {
        const over = () => {
          clearTimeout(late)
          this.waiting.delete(look)
          signal.removeEventListener('abort', over)
          go()
        }
        const look = () => void (news() && over())
        const late = setTimeout(over, HOLD)
        this.waiting.add(look)
        signal.addEventListener('abort', over)
      })
    return ids.map(({ id }) => ({ id, seen: this.version(id), ...this.at(network, id) }))
  }
}

/** For whoever builds the site. A person sees our own words, on our own page. */
const CANT = 'Stillmine doesn’t sign this kind of request.'
const NO = {
  network: 'Stillmine is on the other Stellar network.',
  needs: 'Stillmine can’t do everything this site needs.',
  scam: 'User rejected.',
} as const

/** Which ones a page asks about, and what it knows of each: "id:seen", with commas between. */
export function wanted(header: string | undefined): { id: string; seen: number }[] | undefined {
  const all = (header ?? '').split(',').map((x) => /^([0-9a-f]{32}):(\d{1,16})$/.exec(x.trim()))
  if (!all.length || all.length > TOGETHER || !all.every((m) => !!m)) return undefined
  return all.map((m) => ({ id: m?.[1] as string, seen: Number(m?.[2]) }))
}
export function answerFrom(p: { ask?: unknown; envelope?: unknown; landed?: unknown; no?: unknown }) {
  if (!Number.isSafeInteger(p.ask)) return undefined
  const ask = p.ask as number
  if (p.no === 'refused' || p.no === 'cant') return { ask, answer: { no: p.no } as SiteAnswer }
  if (typeof p.landed === 'boolean') return { ask, answer: { landed: p.landed } as SiteAnswer }
  if (typeof p.envelope === 'string' && p.envelope && p.envelope.length <= SIGNED)
    return { ask, answer: { envelope: p.envelope } as SiteAnswer }
  return undefined
}
