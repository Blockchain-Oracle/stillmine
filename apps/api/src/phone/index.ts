/**
 * Wallets on phones. A phone stops our page while its owner is in their wallet, so the connection is kept here, and one
 * yes is asked for after another. We hold no key. What comes back has to be what we asked for, signed by that address,
 * and the page checks everything on Stellar itself when its owner is back.
 */
import { randomBytes } from 'node:crypto'
import { type Brings, bringHere, OtherError, type OtherNo } from '@stillmine/core/across/bring'
import { bringFromSolana } from '@stillmine/core/across/bring-solana'
import { isAddress, isContract } from '@stillmine/core/address'
import { guardAddress, type OldKey, signedByThem } from '@stillmine/core/chain'
import { MOST_COINS, NETWORKS, type NetworkId, THEIRS, TIME } from '@stillmine/core/config'
import { finish, type Making, Unfinished, undo } from '@stillmine/core/make'
import type { Brought, OnPhone, PhoneFor, ToBring, ToSwitch, Work } from '@stillmine/core/server'
import { TheirsError, troubleOf } from '@stillmine/core/wallet/outside'
import { SignClient } from '@walletconnect/sign-client'
import { reportOf } from '../carry/jobs.ts'
import { log } from '../log.ts'
import type { Served } from '../network.ts'
import { letIn } from '../permissions.ts'
import { appBehind } from '../public.ts'
import { CHAINS, PHONES } from '../settings.ts'
import { jobs } from '../store.ts'
import { askOthers, type Line, seenOn, signs, speaks } from './other.ts'
import { type Connection, connections, line, type Task } from './store.ts'

const MINUTE = 60_000
/** WalletConnect gives a code five minutes. */
const FRESH = 4.5 * MINUTE
/** A code nobody has looked at for this long isn't wanted anymore. Their phone may have stopped the page meanwhile. */
const LEFT = 10 * MINUTE
/** A connection nobody uses for switching ends after a day. */
const DAY = 1_440 * MINUTE
/** How long something waits for them to ask again. */
const PATIENCE = 60 * MINUTE
/** Codes at once: everybody's, and one visitor's. More for the wider places they're at, which neighbours share. */
const MOST = 1_000
const EACH = 10
const WIDER = 4

/** One that waits for a wallet. WalletConnect forgets it when we restart, and the page asks for another. */
interface Code {
  network: NetworkId
  what: PhoneFor
  visitor: string[]
  /** When it was made, and last looked at. */
  made: number
  seen: number
  uri?: string
  refused?: boolean
  making?: Promise<void>
}

type Client = Awaited<ReturnType<typeof SignClient.init>>
type Session = Awaited<ReturnType<Awaited<ReturnType<Client['connect']>>['approval']>>

/** What the page can tell something that waits for its owner's yes. */
interface Waiting {
  again(): void
  stop(why: Unfinished): void
}
const stopped = (detail: string) => new Unfinished({ code: 'not-allowed', detail })

/** The line to it broke. Once it was asked for the last yes, whether that came is something only its network knows. */
export const cutOff = ({ step }: Brought, no: OtherNo): OtherNo =>
  step === 'sending' || step === 'signed' ? 'unsure' : no

export class Phones {
  private readonly served: Map<NetworkId, Served>
  private readonly codes = new Map<string, Code>()
  private readonly busy = new Set<string>()
  private readonly waiting = new Map<string, Waiting>()
  /** Told to stop while nothing was being asked. It does before it asks again. */
  private readonly stopping = new Set<string>()
  /** Wallets that are being asked for dollars now. */
  private readonly asking = new Map<string, AbortController>()
  private client?: Promise<Client>
  constructor(served: Map<NetworkId, Served>) {
    this.served = served
  }

  /** Goes on with what a restart broke off, and ends what's old. */
  resume() {
    if (!PHONES.project) return
    for (const c of connections.all()) {
      if (c.task && isRunning(c.work)) void this.work(c.id)
      // Its answer went to the one that was stopped. If that was the last yes, only their network knows.
      const { brings: b } = c
      if (b && !b.hash && !b.no) connections.save({ ...c, brings: { ...b, no: cutOff(b, 'server') } })
    }
    const tidy = () => {
      for (const c of connections.all())
        if (Date.now() - c.made > DAY && !this.busy.has(c.id)) void this.forget(c.id)
    }
    tidy()
    setInterval(tidy, 60 * MINUTE).unref()
  }

  private open(): Promise<Client> {
    this.client ??= SignClient.init({
      ...{ projectId: PHONES.project, storage: line, logger: 'silent', telemetryEnabled: false },
      metadata: {
        name: 'Stillmine',
        description: 'A Stellar wallet that’s already quantum-safe',
        url: PHONES.site,
        icons: [`${PHONES.site}/touch.png`],
      },
    }).then((client) => {
      const over = ({ topic }: { topic: string }) => {
        const c = connections.by(topic)
        if (!c) return
        // What's on its way can still land, so how it ended stays readable.
        if (this.busy.has(c.id)) this.waiting.get(c.id)?.stop(stopped('disconnected'))
        else if (this.asking.delete(c.id) && c.brings) {
          connections.save({ ...c, brings: { ...c.brings, no: cutOff(c.brings, 'gone') } })
        } else if (!c.work && !c.brings) connections.forget(c.id)
      }
      client.on('session_delete', over)
      client.on('session_expire', over)
      return client
    })
    this.client.catch((e) => {
      this.client = undefined
      log('no-phone-line', { why: String(e?.message ?? e).slice(0, 200) })
    })
    return this.client
  }

  async start(
    network: NetworkId,
    visitor: string[],
    what: PhoneFor,
  ): Promise<{ phone: string; uri: string } | 'full'> {
    const now = Date.now()
    for (const [id, c] of this.codes) if (now - c.seen > LEFT) this.codes.delete(id)
    const from = (place: string) => [...this.codes.values()].filter((c) => c.visitor.includes(place)).length
    if (this.codes.size >= MOST || visitor.some((v, i) => from(v) >= EACH * WIDER ** i)) return 'full'
    const id = randomBytes(16).toString('hex')
    const code: Code = { network, what, visitor, made: 0, seen: now }
    this.codes.set(id, code)
    try {
      await this.renew(id, code)
    } catch (e) {
      this.codes.delete(id)
      throw e
    }
    return { phone: id, uri: code.uri as string }
  }

  private renew(id: string, code: Code): Promise<void> {
    code.making ??= (async () => {
      const client = await this.open()
      const { uri, approval } = await client.connect({
        optionalNamespaces:
          code.what === 'other'
            ? askOthers(code.network)
            : {
                stellar: {
                  chains: [CHAINS[code.network]],
                  methods: ['stellar_signXDR'],
                  events: ['accountsChanged'],
                },
              },
      })
      Object.assign(code, { uri, made: Date.now() })
      // The one before it may still be open in their wallet. Whichever they say yes to is fine.
      approval().then(
        (session) => this.came(id, code, session),
        (e) => {
          if (code.uri === uri && troubleOf(e) === 'refused') code.refused = true
        },
      )
    })().finally(() => {
      code.making = undefined
    })
    return code.making
  }

  private async came(id: string, code: Code, session: Session) {
    const { network, visitor, what } = code
    const chain = `${CHAINS[network]}:`
    const accounts = accountsIn(session)
    const places = what === 'other' ? seenOn(network, accounts) : undefined
    const address =
      Object.values(places ?? {})[0] ?? accounts.find((a) => a.startsWith(chain))?.slice(chain.length) ?? ''
    const wanted = this.codes.get(id) === code
    this.codes.delete(id)
    if (!wanted || (what === 'other' ? !places : !isAddress(address))) return this.leave(session.topic)
    const { metadata } = session.peer
    const name = plain(metadata.name)
    const opens = appBehind(network, what, name, [metadata.redirect?.native, metadata.redirect?.universal])
    const its = { id, network, topic: session.topic, address, name, visitor, ...opens, places }
    connections.save({ ...its, made: Date.now() })
    log('phone-connected', { network, name })
  }

  async at(network: NetworkId, id: string): Promise<OnPhone> {
    const code = this.codes.get(id)
    if (code) {
      code.seen = Date.now()
      if (code.refused) return { at: 'refused' }
      if (code.seen - code.made > FRESH) await this.renew(id, code)
      return { at: 'code', uri: code.uri as string }
    }
    const c = connections.get(id)
    if (c?.network !== network) return { at: 'gone' }
    const { address, name, app, link, work, places, brings } = c
    return { at: 'here', address, name, app, link, work, places, brings }
  }

  /** Takes on a switch, or undoing one. Asked twice, it happens once. */
  take(network: NetworkId, id: string, task: Task): 'ok' | 'gone' | 'shape' {
    const c = connections.get(id)
    if (c?.network !== network) return 'gone'
    if (c.places) return 'shape'
    if (this.busy.has(id)) return c.task?.does === task.does ? 'ok' : 'shape'
    if (task.does === 'switch') {
      const { factory, passphrase } = NETWORKS[network]
      const me = task.handed?.me ?? ''
      if (!factory || task.guard !== guardAddress(factory, me, 0, passphrase)) return 'shape'
    }
    connections.save({ ...c, task, work: { does: task.does } })
    void this.work(id)
    return 'ok'
  }

  /** Asks it to send dollars here, one yes after another. */
  bring(network: NetworkId, id: string, p: ToBring): 'ok' | 'gone' | 'shape' {
    const c = connections.get(id)
    if (c?.network !== network) return 'gone'
    if (!c.places?.[p.from]) return 'shape'
    if (c.brings?.id === p.id && !c.brings.no) return 'ok'
    void this.askFor(c, p)
    return 'ok'
  }
  private async askFor(c: Connection, { most, quick, ...say }: ToBring) {
    const s = this.served.get(c.network)
    if (!s) return
    const stop = new AbortController()
    this.asking.get(c.id)?.abort()
    this.asking.set(c.id, stop)
    let brings: Brought = { id: say.id, step: 'moving' }
    /** One that was stopped has nothing more to say. */
    const note = (more: Partial<Brought>) => {
      const now = connections.get(c.id)
      if (!now || this.asking.get(c.id) !== stop) return
      brings = { ...brings, ...more }
      connections.save({ ...now, brings })
    }
    note({})
    try {
      const client = await this.open()
      const there = () => {
        if (!client.session.keys.includes(c.topic)) throw new OtherError('gone')
        return client.session.get(c.topic)
      }
      const line: Line = {
        accounts: () => accountsIn(there()),
        ping: async () => client.ping({ topic: there().topic }),
        ask: async (chainId, request) => {
          const { topic } = there()
          return client.request({ topic, chainId, expiry: THEIRS.seconds, request })
        },
      }
      const asks: Omit<Brings, 'wallet'> = {
        ...{ network: c.network, say: { ...say, by: c.places?.[say.from] ?? '' } },
        way: { quick, most: BigInt(most) },
        announce: (a) => s.across.note(a, c.visitor),
        on: (step) => note({ step }),
        signal: stop.signal,
      }
      const { from } = say
      const hash =
        from === 'solana'
          ? await bringFromSolana({ ...asks, wallet: signs(c.network, line) })
          : await bringHere({ ...asks, from, wallet: speaks(line) })
      // Also when they've stopped waiting for it: their yes came all the same.
      void s.across.left(say.id, hash)
      const wanted = this.asking.get(c.id) === stop
      note({ hash })
      log('phone-brings', { network: c.network, from: say.from })
      if (wanted) await this.leave(c.topic)
    } catch (e) {
      const no = e instanceof OtherError ? e.why : 'other'
      if (!stop.signal.aborted) log('phone-brings-not', { network: c.network, from: say.from, no })
      note({ no })
    } finally {
      if (this.asking.get(c.id) === stop) this.asking.delete(c.id)
    }
  }

  again(id: string) {
    this.waiting.get(id)?.again()
  }
  stop(id: string) {
    if (this.busy.has(id)) this.stopping.add(id)
    this.waiting.get(id)?.stop(stopped('stopped'))
    this.asking.get(id)?.abort()
    if (!this.asking.delete(id)) return
    const c = connections.get(id)
    if (c) connections.save({ ...c, brings: undefined })
  }
  async forget(id: string) {
    this.codes.delete(id)
    this.stop(id)
    const c = connections.get(id)
    connections.forget(id)
    if (c) await this.leave(c.topic)
  }
  /** They see in their wallet that we're gone. */
  private async leave(topic: string) {
    try {
      const client = await this.open()
      if (client.session.keys.includes(topic))
        await client.disconnect({ topic, reason: { code: 6000, message: 'It’s done' } })
    } catch (e) {
      log('not-disconnected', { why: String((e as Error)?.message ?? e).slice(0, 200) })
    }
  }

  /** From start to end, or to somewhere safe to stop. It reads Stellar each time, so starting again only carries on. */
  private async work(id: string) {
    const first = connections.get(id)
    const s = first && this.served.get(first.network)
    if (!first?.task || !s || this.busy.has(id)) return
    this.busy.add(id)
    const { network, address, name, task, visitor } = first
    let work: Work = { does: task.does, ends: task.ends }
    const note = (more: Partial<Work>) => {
      work = { ...work, ...more }
      const c = connections.get(id)
      if (c) connections.save({ ...c, work })
    }
    const { guard, yesses, coins, stays, leave, ends, handed } = task
    const making: Making = {
      ...{ network, owner: address, guard, by: { id: '', name }, yesses, at: first.made, ends },
      brought: { coins, stays, leave },
    }
    const theirs = this.keyOf(first, note)
    const { stellar } = s
    try {
      if (task.does === 'undo') note({ end: await undo({ stellar, making, theirs }) })
      else {
        const server = {
          open: (_: NetworkId, p: { owner: string; first: string }) => s.wallets.open({ ...p, visitor }),
          allow: (_: NetworkId, p: { guard: string; allow: string }) => s.wallets.allow(p),
          lock: (_: NetworkId, p: { guard: string; lock: string; renewals: string[] }) => s.wallets.lock(p),
          coin: (_: NetworkId, coin: string) => s.keeper.ready(coin, visitor),
          permissions: async () => letIn(network, address),
          hand: s.jobs.take.bind(s.jobs),
          ask: async (_: NetworkId, job: string) => {
            const r = jobs.get(network, job)
            return r && reportOf(r)
          },
        }
        if (!handed) throw stopped('come-back')
        // After a restart, the accounts that pay have to be found again first.
        while (!s.ready) await new Promise((next) => setTimeout(next, TIME.seen))
        await finish({
          ...{ stellar, server, making, theirs, keys: handed },
          step: (step) => note({ step }),
          keep: (m) => note({ ends: m.ends }),
        })
        note({ end: 'done', asks: undefined })
      }
    } catch (e) {
      const why = e instanceof Unfinished ? e.reason : { code: 'busy' as const, detail: String(e) }
      note({ stopped: why, asks: undefined })
    } finally {
      this.busy.delete(id)
      this.waiting.delete(id)
      this.stopping.delete(id)
    }
    log('phone-worked', { network, does: task.does, end: work.end, stopped: work.stopped?.detail })
    // There's nothing left that wallet should be asked for.
    if (work.end === 'done' || work.end === 'undone') await this.leave(first.topic)
  }

  /** The old key, in the wallet on that phone. */
  private keyOf(c: Connection, note: (w: Partial<Work>) => void): OldKey {
    let nth = 0
    return {
      address: c.address,
      theirs: true,
      sign: async (make, why) => {
        nth++
        for (;;) {
          if (this.stopping.has(c.id)) throw stopped('stopped')
          const t = await make()
          const told = this.told(c.id)
          note({ asks: { why, nth } })
          try {
            const back = await Promise.race([this.ask(c, t.toXdr()), told.again])
            if (back !== undefined) {
              const signed = signedByThem(t, back, c.address)
              note({ asks: undefined })
              return signed
            }
          } catch (e) {
            if (e instanceof Unfinished) throw e
            const changed = (e as Error)?.name === 'NotTheSame'
            note({ asks: { why, nth, trouble: changed ? 'changed' : troubleOf(e) } })
            // Whether it's asked again is up to them.
            await told.again
          }
        }
      },
    }
  }
  /** Comes back with nothing when they ask again, and fails when they'd rather stop. */
  private told(id: string): { again: Promise<undefined> } {
    const again = new Promise<undefined>((yes, no) => {
      const late = setTimeout(() => no(stopped('stopped')), PATIENCE).unref()
      const over = (f: () => void) => () => {
        clearTimeout(late)
        f()
      }
      this.waiting.set(id, {
        again: over(() => yes(undefined)),
        stop: (why) => over(() => no(why))(),
      })
    })
    again.catch(() => undefined)
    return { again }
  }
  private async ask({ topic, network }: Connection, xdr: string): Promise<string> {
    const client = await this.open()
    if (!client.session.keys.includes(topic)) throw stopped('disconnected')
    const answer = await client.request<{ signedXDR?: string }>({
      ...{ topic, chainId: CHAINS[network], expiry: THEIRS.seconds },
      request: { method: 'stellar_signXDR', params: { xdr } },
    })
    if (typeof answer?.signedXDR !== 'string') throw new TheirsError('silent')
    return answer.signedXDR
  }
}

const accountsIn = (s: Pick<Session, 'namespaces'>) => Object.values(s.namespaces).flatMap((n) => n.accounts)
const isRunning = (w?: Work) => !!w && !w.end && !w.stopped
/** Whoever wrote that wallet chose its name. It's shown as text, and never long. */
const plain = (name: unknown) =>
  String(name ?? '')
    .replace(/[^\p{L}\p{N} .&'-]/gu, '')
    .trim()
    .slice(0, 24) || 'your wallet'

const text = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= max
const texts = (v: unknown, count: number, max: number): v is string[] =>
  Array.isArray(v) && v.length <= count && v.every((x) => text(x, max))
const small = (v: unknown, most: number): v is number =>
  Number.isSafeInteger(v) && Number(v) >= 0 && Number(v) <= most

/** Dollars from another network, as the page said it. Who and how much is looked at again when it's written down. */
export function bringFrom(p: Partial<ToBring>): ToBring | undefined {
  const { id, owner, guard, from, units, quick, most } = p
  if (!text(id, 32) || !text(owner, 56) || !text(guard, 56) || !text(from, 20)) return undefined
  if (!isAddress(owner) || !isContract(guard) || typeof quick !== 'boolean') return undefined
  if (![units, most].every((n) => text(n, 18) && /^\d+$/.test(n))) return undefined
  // Circle keeps hundredths of a percent. More than one percent isn't what anybody was shown.
  if (BigInt(most as string) * 100n > BigInt(units as string)) return undefined
  return { id, owner, guard, from, units: units as string, quick, most: most as string }
}

/** What the page sent, with nothing else in it. Nothing if it isn't that. */
export function taskFrom(does: Task['does'], p: Partial<ToSwitch & { handed: unknown }>): Task | undefined {
  const { guard, coins, stays, leave, yesses, ends } = p
  if (!text(guard, 56) || !isContract(guard) || !texts(coins, MOST_COINS, 70)) return undefined
  if (!texts(stays, 200, 400) || !texts(leave, 100, 64) || !small(yesses, 500)) return undefined
  // Something handed over ends within minutes. A later end would only keep them from undoing it.
  if (ends !== undefined && !small(ends, Date.now() + THEIRS.life + 10 * TIME.block)) return undefined
  const task = { does, guard, coins, stays, leave, yesses, ends }
  if (does === 'undo') return task
  const { me, ready } = (p.handed ?? {}) as Partial<NonNullable<Task['handed']>>
  const fits =
    text(me, 64) &&
    /^[0-9a-f]{64}$/.test(me) &&
    Array.isArray(ready) &&
    ready.length <= 5 &&
    ready.every(
      (r) =>
        /^\d{1,20}$/.test(String(r?.base)) &&
        [r.first, r.spare].every((h) => /^[0-9a-f]{64}$/.test(String(h))) &&
        (r.order === undefined || text(r.order, 24_000)),
    )
  if (!fits) return undefined
  return {
    ...task,
    handed: {
      me,
      ready: ready.map(({ base, first, spare, order }) => ({ base, first, spare, ...(order && { order }) })),
    },
  }
}
