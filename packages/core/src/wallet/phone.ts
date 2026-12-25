/**
 * A wallet on a phone, reached through our server. A phone stops this page while its owner is in their wallet, so
 * nothing is waited for in one go. It asks how far things are, again and again, and at once when they're back. A page
 * that was closed meanwhile carries on from there. What our server says only moves the screen: whether an address is
 * switched, this device reads on Stellar itself.
 */
import { turnOf } from '../bring/count.ts'
import type { Stellar } from '../chain/index.ts'
import { type NetworkId, THEIRS } from '../config/index.ts'
import type { Reason } from '../flow/action.ts'
import type { Keys } from '../keys/derive.ts'
import type { Finished, Making, Print, Step, Theirs } from '../make/index.ts'
import type { OnPhone, OurServer, PhoneApp, Work } from '../server/index.ts'
import type { Kept, State } from './index.ts'

/** Connecting one, while its page is open. */
export interface PhoneNow {
  network: NetworkId
  /** What opens their wallet. Missing until our server has one. */
  uri?: string
  /** Our server isn't answering. It's asked again by itself. */
  silent?: boolean
  /** The last no, and how many there were. `address`: they connected another one than the one being switched. */
  no?: { nth: number; why: 'refused' | 'address' }
}

export interface OnPhones {
  /** Wallets on phones that can be connected. None when our server can't reach them. */
  phoneApps(network: NetworkId): Promise<PhoneApp[]>
  /** Waits for somebody to connect a wallet on a phone, until `leavePhone`. `phone` in the state says how it's going. */
  connectPhone(network: NetworkId): Promise<void>
  leavePhone(): void
}

/** The wallet that's being made, as this device keeps it. */
type Kin = NonNullable<Kept['making']>
interface Inside {
  server: OurServer
  get(): State
  set(next: Partial<State>): void
  stored: { get(): Kept; change(f: (k: Kept) => Kept): Promise<unknown> }
  note(more: Partial<Kin>): Promise<unknown>
  /** They said yes. `false` when it's another address than the one that's being switched. */
  came(network: NetworkId, owner: string, by: Theirs): Promise<boolean>
}

const PACE = 1_000
/** Our server may be silent this long before it stops here. What it's doing goes on. */
const PATIENCE = 60_000
/** How often Stellar is asked for the end. Its answers can be a moment behind our server's. */
const LOOKS = 8
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
const over = (s: AbortSignal) => new Promise((done) => s.addEventListener('abort', done, { once: true }))
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

export function phones(p: Inside) {
  const { server, set, stored, note } = p
  let turn = 0

  /** How it's going, at the next turn or the moment they're back. A question from before they left is asked again. */
  async function hear(network: NetworkId, id: string): Promise<OnPhone> {
    const page = globalThis.document
    let back = new AbortController()
    const seen = () => void (page.hidden || back.abort())
    page?.addEventListener('visibilitychange', seen)
    try {
      await Promise.race([wait(PACE), over(back.signal)])
      for (;;) {
        back = new AbortController()
        try {
          return await server.phones.at(network, id, back.signal)
        } catch (e) {
          if (!back.signal.aborted) throw e
        }
      }
    } finally {
      page?.removeEventListener('visibilitychange', seen)
    }
  }

  const forgetCode = () => stored.change(({ phone: _, ...k }) => k)

  /** Follows our server until it's done or stopped. Nothing when it doesn't know this connection anymore. */
  async function follow(m: Kin, by: Theirs & { phone: string }): Promise<Work | undefined> {
    let silent = 0
    let last: Work | undefined
    for (;;) {
      let now: OnPhone
      try {
        now = await hear(m.network, by.phone)
        silent = 0
      } catch {
        silent ||= Date.now()
        if (Date.now() - silent > PATIENCE) throw await unfinished({ code: 'busy' })
        continue
      }
      if (now.at !== 'here' || !now.work) return undefined
      const { work } = now
      if (!same(work, last)) await shown(work, m, by)
      last = work
      if (work.end || work.stopped) return work
    }
  }
  async function shown({ step, ends, asks }: Work, m: Kin, by: Theirs) {
    const was = p.get()
    if (ends && ends !== was.ends) await note({ ends })
    if (step && step !== was.step) await note({ step })
    const asking = asks && {
      ...{ by, why: asks.why, open: !asks.trouble, trouble: asks.trouble },
      ...turnOf(asks.why, asks.nth, m.there === 'undo' ? 0 : m.yesses),
    }
    const moved = step !== was.step || !asking !== !was.asks
    set({ ...(step && { step }), ...(ends && { ends }), ...(moved && { since: Date.now() }), asks: asking })
  }

  const unfinished = async (why: Reason) => new (await import('../make/index.ts')).Unfinished(why)
  /** Hands it over. A connection that has ended needs its owner to connect again. */
  async function handOver(work: () => Promise<boolean>) {
    const took = await work().catch(async () => {
      throw await unfinished({ code: 'busy' })
    })
    if (!took) throw await unfinished({ code: 'not-allowed', detail: 'disconnected' })
  }
  /** Until it has really stopped. This page may not have heard of the last thing it handed over, which can still land. */
  async function stopped(m: Kin, by: Theirs & { phone: string }) {
    await handOver(() => server.phones.stop(m.network, by.phone).then(() => true))
    for (;;) {
      const now = await hear(m.network, by.phone).catch(async () => {
        throw await unfinished({ code: 'busy' })
      })
      const work = now.at === 'here' ? now.work : undefined
      if (work?.ends) await note({ ends: work.ends })
      if (!work || work.end || work.stopped) return
    }
  }
  const agreed = ({ guard, yesses = 0, ends, brought }: Making) => ({
    ...{ coins: [], stays: [], leave: [], ...brought },
    ...{ guard, yesses, ends },
  })
  const here = (by?: Theirs) => {
    if (!by?.phone) throw new Error('Not on a phone')
    return { ...by, phone: by.phone }
  }

  return {
    async phoneApps(network) {
      return server.phones.apps(network)
    },

    async connectPhone(network) {
      turn++
      const mine = turn
      const on = () => mine === turn
      const { phone: kept } = stored.get()
      let id = kept?.network === network ? kept.id : undefined
      let nos = 0
      const tell = (more: Partial<PhoneNow>) => {
        const next = { ...p.get().phone, network, ...more }
        if (on() && !same(next, p.get().phone)) set({ phone: next })
      }
      set({ phone: { network } })
      while (on()) {
        try {
          if (!id) {
            const made = await server.phones.start(network)
            if (!on()) return void server.phones.end(network, made.phone).catch(() => undefined)
            id = made.phone
            await stored.change((k) => ({ ...k, phone: { network, id: made.phone } }))
            tell({ uri: made.uri, silent: false })
          }
          const now = await hear(network, id)
          if (!on()) return
          if (now.at === 'code') {
            tell({ uri: now.uri, silent: false })
            continue
          }
          const from = id
          id = undefined
          await forgetCode()
          if (now.at === 'here') {
            const by = { id: now.app ?? '', name: now.name, phone: from, ...(now.link && { link: now.link }) }
            if (await p.came(network, now.address, by)) {
              turn++
              return set({ phone: undefined })
            }
            void server.phones.end(network, from).catch(() => undefined)
          }
          if (now.at !== 'gone')
            tell({ uri: undefined, no: { nth: ++nos, why: now.at === 'here' ? 'address' : 'refused' } })
        } catch {
          tell({ silent: true })
          await wait(2 * PACE)
        }
      }
    },
    leavePhone() {
      turn++
      const { phone } = stored.get()
      set({ phone: undefined })
      if (!phone) return
      void forgetCode()
      void server.phones.end(phone.network, phone.id).catch(() => undefined)
    },

    /**
     * Switches an address whose old key is in a wallet on a phone. With `keys` it does what only the new key can, and
     * hands the rest over. Without them it follows what was handed over before.
     */
    async make(
      stellar: Stellar,
      m: Kin,
      keys: Keys | undefined,
      p: { step(s: Step): void; keep(m: Making): Promise<void> },
    ): Promise<Finished> {
      const [{ finish }, { prepare, cameOut }] = await Promise.all([
        import('../make/index.ts'),
        import('../make/handed.ts'),
      ])
      const by = here(m.by)
      let prints: Print[] = m.prints ?? []
      let work: Work | undefined
      const handed = keys && (await prepare({ stellar, server, keys, making: m }))
      if (keys && !handed) {
        // The old key is off, so the new one finishes it from here.
        const theirs = { address: m.owner, theirs: true, sign: () => Promise.reject(new Error('It’s off')) }
        await finish({ ...{ stellar, server, keys, making: m, theirs }, ...p })
        work = { does: 'switch', end: 'done' }
      } else {
        if (handed) {
          const made = handed.ready.map(({ base, first, spare }) => ({ base, first, spare }))
          prints = [...prints.filter((x) => !made.some((y) => y.base === x.base)), ...made]
          // Written down first: without these, nobody could tell later whether it came out right.
          await note({ prints, there: 'switch' })
          await handOver(() => server.phones.switch(m.network, by.phone, { ...agreed(m), handed }))
        }
        work = await follow(m, by)
      }
      const done = work?.end === 'done'
      for (let i = 0; i < LOOKS; i++) {
        if (i) await wait(PACE)
        const out = await cameOut({ stellar, server, making: m, prints }).catch(() => undefined)
        if (out?.how === 'ours') return out.still ? { still: out.still } : {}
        // It's still on, as our server says too.
        if (out?.how === 'on' && !done) break
        if (out?.how === 'not-ours' && i === LOOKS - 1)
          throw await unfinished({ code: 'not-allowed', detail: 'not-ours' })
      }
      if (work) throw await unfinished(work.stopped ?? { code: 'busy' })
      // It may have handed something over that we never heard about.
      await note({ ends: Math.max(stored.get().making?.ends ?? 0, Date.now() + THEIRS.life) })
      throw await unfinished({ code: 'not-allowed', detail: 'disconnected' })
    },

    /** Takes back what our guard was allowed. That needs no new key, only a yes in their wallet. */
    async undo(stellar: Stellar, m: Kin): Promise<'undone' | 'off' | 'too-early'> {
      const { undo, Unfinished } = await import('../make/index.ts')
      const by = here(m.by)
      /** What Stellar says. Nothing while there's something left that only their wallet can take back. */
      const stands = () =>
        undo({ stellar, making: stored.get().making ?? m }).catch((e) => {
          if (e instanceof Unfinished && e.reason.detail === 'their-wallet') return undefined
          throw e
        })
      if (m.there !== 'undo') {
        // It may still be asking for the switch.
        await stopped(m, by)
        const now = await stands()
        if (now) return now
        await note({ there: 'undo' })
        await handOver(() => server.phones.undo(m.network, by.phone, agreed(stored.get().making ?? m)))
      }
      const work = await follow({ ...m, there: 'undo' }, by).finally(() => note({ there: undefined }))
      if (!work) throw await unfinished({ code: 'not-allowed', detail: 'disconnected' })
      if (work.end === 'off' || work.end === 'too-early') return work.end
      if (work.stopped) throw await unfinished(work.stopped)
      const how = await stands()
      if (!how) throw await unfinished({ code: 'busy' })
      return how
    },

    again: ({ network, by }: Pick<Making, 'network' | 'by'>) =>
      server.phones.again(network, here(by).phone).catch(() => undefined),
    stop: ({ network, by }: Pick<Making, 'network' | 'by'>) =>
      server.phones.stop(network, here(by).phone).catch(() => undefined),
    end: ({ network, by }: { network: NetworkId; by: Theirs }) =>
      server.phones.end(network, here(by).phone).catch(() => undefined),
  } satisfies OnPhones & Record<string, unknown>
}
