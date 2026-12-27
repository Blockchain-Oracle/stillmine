/**
 * Other people's sites, for the wallet on screen. Our server holds the line to each. This hears what a site wants, reads
 * it here, and after one yes opens the address, signs, and follows that until Stellar has decided. What's open and what
 * was signed is written down first, so a page that was closed goes on where it was and never signs the same thing twice.
 */
import type { Keypair } from '@stellar/stellar-sdk'
import type { Step, Visit } from '../change/index.ts'
import { type NetworkId, SITES, TIME } from '../config/index.ts'
import type { Reason } from '../flow/action.ts'
import type { Keys } from '../keys/derive.ts'
import { pause, steady, wait } from '../server/hear.ts'
import type { AtSite, Nearby, OurServer, SiteAnswer, SiteAsk, SiteWho } from '../server/index.ts'
import type { Asked, Came, Sent, SiteNo } from '../sites/index.ts'
import { type Kept, type Saved, type State, walletId } from './index.ts'
import { isNear } from './near.ts'
import { alone, inTurn, whileAsking } from './turn.ts'

/** One site, by the number our server knows it by. */
export type SiteNow = AtSite<SiteAsk> & { id: string }

/** The address is open for other sites. */
export interface VisitNow {
  /** When it closes by itself, by this device's clock. Missing until somebody has said. */
  until?: number
  /** They asked for it to be closed now. */
  closing?: true
  /** It was asked to close and is still open. */
  stuck?: true
}

/** Their yes to something a site asked, from the passkey on, until they've seen how it ended. */
export interface YesNow {
  site: string
  ask: number
  who: SiteWho
  at: number
  /** What they said yes to. Missing after the page was loaded again. */
  asked?: Asked
  /** The address has to be opened for it first. */
  opens?: true
  step: Exclude<Step, 'done'> | 'signing' | 'landing'
  hash?: string
  /** We send it, and not the site. */
  sends?: true
  /**
   * `late`: the site had stopped waiting, so nothing was sent. `refused`: Stellar didn't take it from us. `waiting`: the
   * site has it and keeps it. That one can still turn into another.
   */
  end?: Came | 'late' | 'refused' | 'waiting'
  /** It can't be signed as it is anymore. */
  no?: SiteNo
  stopped?: Reason
}

export interface SitesNow {
  /** Every one, also those that were turned down or let go while this page was open. Missing until somebody has said. */
  all?: SiteNow[]
  /** Those that nobody has said anything about yet. */
  unheard?: string[]
  /** Our server isn't answering. It's asked again by itself. */
  silent?: true
  visit?: VisitNow
  /** When this device saw on Stellar that its last opening is over. Whatever was read before that isn't true anymore. */
  shut?: number
  yes?: YesNow
  /** What this device has said yes to lately, by `askId`. Another window of it may have been the one. */
  signed?: string[]
}
export const askId = (site: string, ask: number) => `${site} ${ask}`

/**
 * A paper that was signed for a site, written down before anybody else has it. It stays written down for as long as the
 * site can ask for it, so nothing is ever signed twice.
 */
export interface Given extends Sent {
  site: string
  ask: number
  who: SiteWho
  at: number
  /** When the site stops waiting for it. */
  waits: number
  /** Still to be handed over. However often that's tried, it's the same paper. */
  envelope?: string
  /** We send it, and the site still has to hear how it went. */
  sends?: true
  /** The site gets this back once it has landed. */
  back?: string
  /** It's taking long, or the site was gone. It's still watched, and nobody has to look at that. */
  quiet?: true
  /** Stellar has decided. */
  over?: true
}

type OpenOne = Visit & { until?: number; open?: true; off?: true }

/** What this device remembers about it, each by `walletId`. */
export interface KeptSites {
  sites?: Record<string, string[]>
  /**
   * `open`: it did open. It's written down before that too, with what closes it. `off`: we stopped before it opened. It
   * may open all the same, and then it's closed right away.
   */
  visits?: Record<string, OpenOne>
  given?: Record<string, Given[]>
}

export interface OnSites {
  /** `link`: the code a site shows. `old`: it was used before, or waited too long. `full`: more than we can hold. */
  connectSite(link: string): Promise<{ site: string } | 'old' | 'full'>
  /** A site in this browser asks for the wallet that's on screen. */
  meetSite(site: string): Promise<void>
  /** Whether the site may see this address. `false`: it isn't asking anymore. */
  decideSite(site: string, yes: boolean): Promise<boolean>
  leaveSite(site: string): Promise<void>
  /** What it asks for, read on this device and tried out on Stellar. Or why we never sign that. */
  readAsk(ask: SiteAsk): Promise<Asked | { no: SiteNo }>
  /**
   * One yes, with the passkey: it opens the address if that isn't open, and signs exactly what was shown. How it goes is
   * in the state. `page`: the one they're on. Leaving it before the passkey answers calls it off.
   */
  approve(site: string, ask: SiteAsk, asked: Asked, page?: AbortSignal): Promise<void>
  /** `cant`: we don't sign this kind of thing. `false`: the site wasn't waiting anymore. */
  refuse(site: string, ask: SiteAsk, why: 'refused' | 'cant'): Promise<boolean>
  /** They've seen how their last yes ended. */
  seenYes(): void
  /** Closes the address before its time is over. */
  closeVisit(): Promise<void>
}

interface Inside {
  server: OurServer
  nearby?: Nearby | undefined
  get(): State
  set(next: Partial<State>): void
  stored: { get(): Kept; read(): Promise<Kept>; change(f: (k: Kept) => Kept): Promise<unknown> }
  chain(
    network: NetworkId,
  ): Promise<typeof import('../chain/index.ts') & { stellar: import('../chain/index.ts').Stellar }>
  withKeys<T>(
    id: string | undefined,
    must: string | undefined,
    use: (k: Keys, passkey: string) => Promise<T> | T,
    here?: AbortSignal,
  ): Promise<T>
}

const CHANNEL = 'stillmine-sites'
/** Between two looks at an address that's open, in case it was closed from somewhere else. */
const LOOK = 15_000
/** After our server didn't answer. */
const AGAIN = 4_000
/** Our server gets this long to close it, before this device does. */
const CLOSES = 20_000
/** Another yes waits this long for the last one: both would use the address's next number, and only one could land. */
const FLIES = 90_000
/** An answered request is remembered for this much longer than the site can wait. This device's clock may be wrong. */
const KEPT = 86_400_000
/** What we send ourselves needs this long to land, and the site to hear of it. */
const TELLS = 10_000
/** With less time left than this, what's signed now could reach Stellar after the closing. */
const SHORT = SITES.lands * 1_000 + 10_000
const engine = () => import('../change/index.ts')
const reader = () => import('../sites/index.ts')

/**
 * The same site's connections from before, once it asks to connect again: it has forgotten them, and they'd only stand
 * beside the new one. Not one that still asks for something. Not one the browser says is somewhere else, or a site that
 * only calls itself the same could end the real one.
 */
export function before(site: string, all: SiteNow[]): string[] {
  const it = all.find((s) => s.id === site)
  if (it?.at !== 'asks' || !(it.who.real || it.who.says)) return []
  const { real, says } = it.who
  return all
    .filter((s) => s.at === 'here' && !s.asks.length && s.who.real === real && s.who.says === says)
    .map((s) => s.id)
}

export function onSites(p: Inside): OnSites & {
  load(): void
  leaving(w: Saved): void
  closes(w: Saved): Promise<void>
} {
  const { server, stored, nearby } = p
  /** Whoever holds the line to a site. */
  const by = (site: string) => (nearby && isNear(site) ? nearby : server.sites)
  /** How each wallet of this device stands. The one on screen is in the state. */
  const now = new Map<string, SitesNow>()
  /** Turned down, or let go, while this page was open, and by which wallet. Our server has forgotten them. */
  const past = new Map<string, { of: string; site: SiteNow }>()
  /** Which wallet, and which of its sites, each side is being asked about. */
  const lines = new Map<'near' | 'far', { hears: string; stop: AbortController }>()
  /** Whose open address, and which signed paper, this page is already looking after. */
  const minding = new Set<string>()

  const here = () => {
    const w = p.get().wallet
    if (!w) throw new Error('No wallet')
    return w
  }
  const locked = ({ network, owner, guard }: Saved) => ({ network, owner, guard })
  const of = (w: Saved): SitesNow => now.get(walletId(w)) ?? {}
  const kept = (w: Saved, all = stored.get()) => all.given?.[walletId(w)] ?? []
  const tell = (w: Saved, more: Partial<SitesNow>) => {
    const next: SitesNow = { ...of(w), ...more, signed: kept(w).map((g) => askId(g.site, g.ask)) }
    // Our server goes on naming it until the site has its answer. Here it's answered.
    next.all = next.all?.map((s) =>
      s.at === 'here' ? { ...s, asks: s.asks.filter((a) => !next.signed?.includes(askId(s.id, a.id))) } : s,
    )
    now.set(walletId(w), next)
    const on = p.get().wallet
    if (on && walletId(on) === walletId(w)) p.set({ sites: next })
  }
  const others = globalThis.document && globalThis.BroadcastChannel && new BroadcastChannel(CHANNEL)
  others?.addEventListener('message', () => void stored.read().then(load))

  /** Changes one part of what this device remembers about one wallet. */
  async function note<K extends keyof KeptSites>(
    w: Saved,
    part: K,
    f: (was: NonNullable<KeptSites[K]>[string] | undefined) => NonNullable<KeptSites[K]>[string] | undefined,
  ) {
    const id = walletId(w)
    await stored.change((k) => {
      const { [id]: was, ...rest } = (k[part] ?? {}) as Record<string, never>
      const next = f(was)
      return { ...k, [part]: { ...rest, ...(next && { [id]: next }) } }
    })
    others?.postMessage('')
  }
  const forgets = (w: Saved, gone: string[]) =>
    note(w, 'sites', (was) => {
      const left = was?.filter((s) => !gone.includes(s))
      return left?.length ? left : undefined
    })
  const mine = (w: Saved, all: SiteNow[]) => [
    ...all,
    ...[...past.values()]
      .filter((p) => p.of === walletId(w) && !all.some((s) => s.id === p.site.id))
      .map((p) => p.site),
  ]

  /** What one side says about its own sites. The other side's stay as they were last heard. */
  const heard = (w: Saved, ids: string[], all: SiteNow[]) => {
    const { sites } = stored.get()
    const still = (sites?.[walletId(w)] ?? []).filter((id) => !ids.includes(id))
    const rest = (of(w).all ?? []).filter((s) => still.includes(s.id))
    const unheard = still.filter((id) => !rest.some((s) => s.id === id))
    tell(w, { all: mine(w, [...rest, ...all]), unheard })
  }

  /** Asks how each of them stands, for as long as this wallet is on screen with these sites. All of them on one side. */
  async function hearing(w: Saved, ids: string[], signal: AbortSignal) {
    const [first = ''] = ids
    const side = by(first)
    const far = !isNear(first)
    const seen = new Map<string, number>()
    while (!signal.aborted) {
      try {
        const asks = ids.map((id) => ({ id, seen: seen.get(id) ?? 0 }))
        const all = await steady((s) => side.look(w.network, asks, s), signal)
        // Another window writes down what it signs before the site has it. So by now that can be read here.
        await stored.read().catch(() => undefined)
        if (signal.aborted) return
        for (const { id, seen: n } of all) seen.set(id, n)
        const over = all.filter((s) => s.at === 'gone' || s.at === 'no')
        for (const site of over) past.set(site.id, { of: walletId(w), site })
        heard(w, ids, all)
        if (far) tell(w, { silent: undefined })
        if (over.length) {
          await forgets(
            w,
            over.map((s) => s.id),
          )
          return load()
        }
      } catch {
        if (signal.aborted) return
        if (far) tell(w, { silent: true })
        await pause(AGAIN, signal)
      }
    }
  }

  /** Nothing if nobody can say. */
  const stands = (w: Saved, v: Visit) =>
    Promise.all([engine(), p.chain(w.network)])
      .then(([{ standsAt }, { stellar }]) => standsAt(stellar, w.owner, v))
      .catch(() => undefined)
  /** Whether it's shut within so long. */
  async function shut(w: Saved, v: OpenOne) {
    for (const end = Date.now() + CLOSES; Date.now() < end; await wait(1_000)) {
      const now = await stands(w, v)
      if (now === 'shut') return true
      if (now !== 'before' || v.open) continue
      // It never opened, and our server says that it won't anymore.
      const told = await server.changed(w.network, v.id).catch(() => 'silent' as const)
      if (told !== 'silent' && told?.state !== 'running') return true
    }
    return false
  }
  /** Nothing of ours is open anymore. Another window of this device may have been the one that closed it. */
  const over = (w: Saved) => tell(w, { visit: undefined, ...(of(w).visit && { shut: Date.now() }) })
  async function closed(w: Saved, id: string) {
    await note(w, 'visits', (v) => (v?.id === id ? undefined : v))
    // The next one may be open by now.
    if (!stored.get().visits?.[walletId(w)]) over(w)
  }
  /** Our server first: it has nothing else to wait for. Without it, this device sends the same closing. */
  async function shutNow(w: Saved, v: OpenOne): Promise<boolean> {
    await server.callOff(w.network, v.id).catch(() => undefined)
    let done = await shut(w, v)
    if (!done) {
      await Promise.all([engine(), p.chain(w.network)])
        .then(([{ closeNow }, { stellar }]) => closeNow(stellar, w.owner, v))
        .catch(() => undefined)
      done = await shut(w, v)
    }
    // If it can't be written down, `mind` lets go of it later.
    if (done) await closed(w, v.id).catch(() => undefined)
    return done
  }

  /** Looks after an open address until it's closed. */
  async function mind(w: Saved) {
    const id = walletId(w)
    if (minding.has(id)) return
    minding.add(id)
    /** Looks without an answer that settles it. */
    let looks = 0
    try {
      for (;;) {
        const v = stored.get().visits?.[id]
        if (!v) return over(w)
        const told = await server.changed(w.network, v.id).catch(() => 'silent' as const)
        const left = told === 'silent' ? undefined : told?.left
        if (left !== undefined && !v.off) {
          looks = 0
          tell(w, { visit: { ...of(w).visit, until: Date.now() + left, stuck: undefined } })
          await pause(Math.min(left + 1_000, LOOK))
          continue
        }
        const now = await stands(w, v)
        // What closes it is let go of once nothing can open it anymore. If it hasn't opened yet, that's when its time is
        // over: until then somebody may still be at it, whatever our server says.
        const running = told !== 'silent' && told?.state === 'running'
        const never = now === 'before' && !running && !v.open && Date.now() > (v.until ?? 0)
        if (now === 'shut' || never) {
          await closed(w, v.id)
          continue
        }
        if (now === 'open') {
          looks = 0
          if (!v.open) await note(w, 'visits', (x) => (x?.id === v.id ? { ...x, open: true } : x))
          const until = of(w).visit?.until ?? v.until
          tell(w, { visit: { ...of(w).visit, ...(until && { until }) } })
          // It should be closed by now, and nobody has done it.
          if ((v.off || (until && Date.now() > until + CLOSES)) && !of(w).visit?.closing)
            if (!(await shutNow(w, v))) tell(w, { visit: { ...of(w).visit, stuck: true } })
        }
        await pause(now === 'open' ? LOOK / 3 : running || ++looks < 6 ? 2_000 : LOOK)
      }
    } finally {
      minding.delete(id)
    }
  }

  /**
   * The key that signs for a site. The address is opened for it, unless it's open already and stays so for long enough
   * to get something through.
   */
  async function letIn(w: Saved, keys: Keys, say: (more: Partial<YesNow>) => void): Promise<Keypair> {
    const [c, { stellar }] = await Promise.all([engine(), p.chain(w.network)])
    const asks = { stellar, server, keys, wallet: locked(w) }
    const v = stored.get().visits?.[walletId(w)]
    const told = v && (await server.changed(w.network, v.id).catch(() => undefined))
    if (v && told?.left !== undefined && told.left < SHORT) await shutNow(w, v)
    // A page that was closed in the middle of opening it left that to our server. It's a matter of seconds.
    const waits = v && told?.state === 'running' && told.left === undefined ? CLOSES : 0
    for (const end = Date.now() + waits; ; await wait(TIME.block / 4)) {
      const key = await c.visitKey(asks)
      if (key) return key
      if (Date.now() >= end) break
    }
    say({ opens: true })
    const until = Date.now() + SITES.open
    const visit = await c
      .openFor({
        ...asks,
        step: (step) => step !== 'done' && say({ step }),
        keep: (v) => note(w, 'visits', () => ({ ...v, until })),
      })
      .catch(async (e) => {
        // Whoever was asked to open it may still do that. Then this device closes it again.
        await note(w, 'visits', (v) => (v && !v.open ? { ...v, off: true } : v))
        void mind(w)
        throw e
      })
    await note(w, 'visits', () => ({ ...visit, until, open: true }))
    tell(w, { visit: { until } })
    void mind(w)
    const key = await c.visitKey(asks)
    if (key) return key
    throw new (await import('../make/index.ts')).Unfinished({ code: 'busy', detail: 'closed again' })
  }

  /** Changes what's written down about one signed paper. */
  const keep = (w: Saved, hash: string, f: (g: Given) => Given) =>
    note(w, 'given', (all) => all?.map((g) => (g.hash === hash ? f(g) : g)))

  /**
   * Follows what was signed until Stellar has decided, and hands it over first if nobody has it yet. `first`: this was
   * never tried before. `shown`: they're waiting for it.
   */
  async function finish(w: Saved, g: Given, p2: { first?: boolean; shown?: Partial<YesNow> } = {}) {
    const { site, ask, who, at, hash, sends } = g
    const { first, shown } = p2
    // They may have looked at it and gone on to the next one.
    const say = (more: Partial<YesNow>) => {
      const { yes } = of(w)
      if (yes?.hash === hash) tell(w, { yes: { ...yes, ...more } })
    }
    if (shown)
      tell(w, {
        yes: {
          ...{ ...shown, site, ask, who, at, hash },
          ...(sends && { sends }),
          step: g.envelope ? 'signing' : 'landing',
        },
      })
    const [{ follow }, { stellar }] = await Promise.all([reader(), p.chain(w.network)])
    const over = new AbortController()
    let nobody: 'late' | 'refused' | undefined
    const pass = async () => {
      if (!g.envelope) return
      nobody = await handOver(w, { ...g, envelope: g.envelope }, !!first, over.signal)
      if (over.signal.aborted) return
      // Before anybody is told: a page that's opened next would hand it over again.
      await keep(w, hash, ({ envelope: _, ...x }) => ({ ...x, ...(nobody && { quiet: true as const }) }))
      say(nobody ? { end: nobody } : { step: 'landing' })
      // It never left this device, so there's nothing to look for.
      if (nobody === 'refused' || (nobody && sends)) over.abort()
    }
    const passing = pass().catch(() => undefined)
    const end = await follow(stellar, w.owner, g, {
      signal: over.signal,
      slow: () => {
        void keep(w, hash, (x) => ({ ...x, quiet: true }))
        if (!sends && !nobody) say({ end: 'waiting' })
      },
    })
    over.abort()
    await passing
    if (sends) await handed(w, g, { landed: end === 'landed', ...(g.back && { envelope: g.back }) })
    await keep(w, hash, ({ envelope: _, ...x }) => ({ ...x, over: true }))
    // It was our server who said that the site was gone. If it landed after all, that's what counts.
    if (end && (nobody !== 'late' || end !== 'over')) say({ end })
  }
  /**
   * To the site, or to Stellar where that's ours to do. It's tried until somebody has it, or it's over. Says who
   * certainly doesn't have it: `late`, the site was gone. `refused`, Stellar didn't take it. After an answer that got
   * lost, a no isn't certain anymore: it can mean that the first one arrived.
   */
  async function handOver(
    w: Saved,
    g: Given & { envelope: string },
    first: boolean,
    signal: AbortSignal,
  ): Promise<'late' | 'refused' | undefined> {
    const [{ sendIt }, { stellar }] = await Promise.all([reader(), p.chain(w.network)])
    for (let sure = first; !signal.aborted; ) {
      try {
        const { site, ask, envelope, sends } = g
        // Another window may have said no to it a moment ago. The site has heard that, so it must stay true.
        if (sends && isNear(site) && !(await nearby?.waits(site, ask))) return sure ? 'late' : undefined
        const took = sends
          ? await sendIt(stellar, envelope)
          : await by(site).answer(w.network, site, ask, { envelope })
        return took || !sure ? undefined : sends ? 'refused' : 'late'
      } catch {
        sure = false
        await pause(AGAIN / 2, signal)
      }
    }
    return undefined
  }
  /** Tells the site how it went. If that doesn't get there, it stops waiting by itself. */
  async function handed(w: Saved, { site, ask }: Pick<Given, 'site' | 'ask'>, a: SiteAnswer): Promise<void> {
    for (let i = 0; i < 3; i++)
      try {
        return void (await by(site).answer(w.network, site, ask, a))
      } catch {
        await wait(AGAIN / 2)
      }
  }
  /** Signed on a page that's gone, or in another window that may be closed before it's done. */
  async function takeOver(w: Saved, { site, ask, hash }: Given, last: boolean) {
    if (minding.has(hash)) return
    minding.add(hash)
    try {
      await inTurn(askId(site, ask), async () => {
        await stored.read()
        const g = kept(w).find((x) => x.hash === hash)
        if (g && !g.over) await finish(w, g, last && !g.quiet && !of(w).yes ? { shown: {} } : {})
      })
    } finally {
      minding.delete(hash)
    }
  }

  function load() {
    const w = p.get().wallet
    if (!w) {
      for (const l of lines.values()) l.stop.abort()
      return lines.clear()
    }
    const id = walletId(w)
    const { sites, visits } = stored.get()
    const ids = sites?.[id] ?? []
    const { all = [] } = of(w)
    // What another window signed is news here too.
    tell(w, { unheard: ids.filter((id) => !all.some((s) => s.id === id)) })
    for (const side of ['near', 'far'] as const) {
      const its = ids.filter((s) => isNear(s) === (side === 'near'))
      const hears = [id, ...its].join(' ')
      if (lines.get(side)?.hears === hears) continue
      lines.get(side)?.stop.abort()
      const stop = new AbortController()
      lines.set(side, { hears, stop })
      if (its.length) void hearing(w, its, stop.signal)
      else if (side === 'far') tell(w, { silent: undefined })
    }
    if (!ids.length) heard(w, [], [])
    const v = visits?.[id]
    // Said at once. A page that waits for our server here takes this visit for another device's.
    if (v?.open && !of(w).visit && (v.until ?? 0) > Date.now()) tell(w, { visit: { until: v.until } })
    if (v) void mind(w)
    const flying = kept(w).filter((g) => !g.over)
    for (const g of flying) void takeOver(w, g, g === flying.at(-1)).catch(() => undefined)
  }

  async function meet(w: Saved, site: string) {
    past.delete(site)
    // One that's connected already stays as it is. Of any other, nothing is known until it's asked.
    const { all, unheard = [] } = of(w)
    const rest = all?.filter((s) => s.id !== site || s.at === 'here')
    tell(w, { all: rest, ...(!rest?.some((s) => s.id === site) && { unheard: [...unheard, site] }) })
    await note(w, 'sites', (was = []) => [...was.filter((s) => s !== site), site])
    // Whoever is being asked already only answers with news, and how it stands may be none.
    const side = isNear(site) ? 'near' : 'far'
    lines.get(side)?.stop.abort()
    lines.delete(side)
    load()
  }

  return {
    load,
    async closes(w) {
      const v = stored.get().visits?.[walletId(w)]
      if (v) await shutNow(w, v)
    },
    leaving(w) {
      const id = walletId(w)
      const { sites, visits } = stored.get()
      for (const site of sites?.[id] ?? [])
        void by(site)
          .end(w.network, site)
          .catch(() => undefined)
      // Nobody here will be left to close it, so our server does that now and not in ten minutes.
      const v = visits?.[id]
      if (v) void server.callOff(w.network, v.id).catch(() => undefined)
      now.delete(id)
      void Promise.all((['sites', 'visits', 'given'] as const).map((part) => note(w, part, () => undefined)))
    },

    async connectSite(link) {
      const w = here()
      const r = await server.sites.start(w.network, { owner: w.owner, link })
      if (typeof r === 'string') return r
      await meet(w, r.site)
      return r
    },
    async meetSite(site) {
      const w = here()
      await nearby?.meet(w.network, site, w.owner)
      // Asked for another one of their wallets first.
      const id = walletId(w)
      if (Object.entries(stored.get().sites ?? {}).some(([k, all]) => k !== id && all.includes(site)))
        await stored.change((k) => ({
          ...k,
          sites: Object.fromEntries(
            Object.entries(k.sites ?? {}).map(([o, all]) => [
              o,
              o === id ? all : all.filter((s) => s !== site),
            ]),
          ),
        }))
      await meet(w, site)
    },
    async decideSite(site, yes) {
      const w = here()
      // These end first: some sites let go of everything as soon as one connection ends.
      const old = yes ? before(site, of(w).all ?? []) : []
      await Promise.all(
        old.map((id) =>
          by(id)
            .end(w.network, id)
            .catch(() => undefined),
        ),
      )
      const still = await by(site).decide(w.network, site, yes)
      const over = yes && still ? old : [...old, site]
      if (over.length) {
        await forgets(w, over)
        load()
      }
      return still
    },
    async leaveSite(site) {
      const w = here()
      await by(site).end(w.network, site)
      await forgets(w, [site])
      load()
    },

    async readAsk({ envelope }) {
      const w = here()
      const [{ lookAt, SiteStop }, { stellar }] = await Promise.all([reader(), p.chain(w.network)])
      try {
        return await lookAt(stellar, envelope, w)
      } catch (e) {
        if (e instanceof SiteStop) return { no: e.why }
        throw e
      }
    },

    async approve(site, ask, asked, page) {
      const w = here()
      const { asking, answered } = whileAsking(page)
      const [s, { Unfinished }, { stellar }] = await Promise.all([
        reader(),
        import('../make/index.ts'),
        p.chain(w.network),
      ])
      const at = of(w).all?.find((x) => x.id === site)
      const who = at && 'who' in at ? at.who : undefined
      if (!who) throw new Unfinished({ code: 'busy', detail: 'gone' })
      const yes: YesNow = { site, ask: ask.id, who, asked, at: Date.now(), step: 'reading' }
      const say = (more: Partial<YesNow>) => tell(w, { yes: { ...(of(w).yes ?? yes), ...more } })

      const no = () => new Unfinished({ code: 'busy', detail: 'other-window' })
      const mine = (g: Given) => g.site === site && g.ask === ask.id
      /** Whether the site still waits, for long enough. What's sent for one that has given up would be paid twice. */
      const waits = () =>
        Date.now() < ask.until - (ask.sends ? TELLS : 0) &&
        !!of(w).all?.some((x) => x.id === site && x.at === 'here' && x.asks.some((a) => a.id === ask.id))
      const sign = async (keys: Keys): Promise<Given | undefined> => {
        answered()
        // Another window may have answered it while this one was looking, or be in the middle of something else.
        const all = kept(w, await stored.read())
        if (all.some(mine)) throw no()
        if (all.some((g) => !g.over && !g.quiet && Date.now() - g.at < FLIES)) throw no()
        tell(w, { yes })
        try {
          const key = await letIn(w, keys, say)
          if (!waits()) return void say({ end: 'late' })
          say({ step: 'signing' })
          const { sends } = ask
          const given = await s.giveYes(stellar, asked, w.owner, key, sends)
          const g: Given = {
            ...{ ...given, site, ask: ask.id, who, at: yes.at, waits: ask.until },
            ...(sends && { sends: true }),
            ...(sends && isNear(site) && { back: given.envelope }),
          }
          minding.add(g.hash)
          await note(w, 'given', (was = []) => {
            // If this device's storage couldn't be read before, this is where that shows.
            if (was.some(mine)) throw no()
            return [...was.filter((x) => !x.over || Date.now() < x.waits + KEPT), g]
          })
          return g
        } catch (e) {
          if (e instanceof s.SiteStop) say({ no: e.why })
          else
            say({
              stopped:
                e instanceof Unfinished
                  ? e.reason
                  : { code: 'busy', detail: String((e as Error)?.message ?? e) },
            })
        }
        return undefined
      }
      // Only until it's signed: a site may keep it for as long as it likes, and nothing else should wait for that.
      await alone(
        async () => {
          const g = await alone(() => p.withKeys(w.passkey, w.key, sign, asking))
          if (g)
            await finish(w, g, { first: true, shown: { ...of(w).yes } }).finally(() => minding.delete(g.hash))
        },
        askId(site, ask.id),
      )
    },
    async refuse(site, ask, why) {
      const { network } = here()
      return by(site).answer(network, site, ask.id, { no: why })
    },
    seenYes() {
      tell(here(), { yes: undefined })
    },

    async closeVisit() {
      const w = here()
      const v = stored.get().visits?.[walletId(w)]
      if (!v) return
      tell(w, { visit: { ...of(w).visit, closing: true, stuck: undefined } })
      if (await shutNow(w, v)) return
      tell(w, { visit: { ...of(w).visit, closing: undefined, stuck: true } })
    },
  }
}
