/**
 * What an open wallet can change about itself: its keys, its coins, its permissions, or leaving. And how a new device
 * gets in, from another one or from backup words. The hard part is in `change`; this asks for the passkey, writes down
 * what's running, and says where it is.
 */
import type { Transaction } from '@stellar/stellar-sdk'
import type { DeviceCode, Health, Pairing, Step, Want } from '../change/index.ts'
import { type NetworkId, TIME } from '../config/index.ts'
import type { Reason } from '../flow/action.ts'
import { type Keys, nameOf, nameOfPublic, wipe } from '../keys/derive.ts'
import type { Passkeys } from '../keys/passkey.ts'
import type { OurServer } from '../server/index.ts'
import { type Kept, type KeyNote, type Saved, type State, walletId } from './index.ts'
import { alone, CHANGING, whileAsking } from './turn.ts'

export type { Health, Want } from '../change/index.ts'

/** A change to this wallet, from the moment it's handed over until they've seen how it ended. */
export interface Changing {
  owner: string
  want: Want
  at: number
  /** Which one it is, for our server. Missing until everything is signed. */
  id?: string
}

export interface ChangeNow extends Changing {
  step: Step
  /** Our server isn't doing it, so this device has to stay open. */
  alone?: boolean
  /** It didn't work out. `open`: it's halfway, and only a key of this wallet can finish it. */
  stopped?: Reason & { open?: boolean }
}

/** A passkey made a moment ago, for a wallet that's already there. */
export interface Fresh {
  passkey: string
  key: string
}

export interface Devices {
  /** What anyone can see about this wallet: its keys, how long its permissions last, whether something's wrong. */
  /** `want`: also whether a collection already lets this wallet send. */
  health(want?: Want): Promise<Health>
  /**
   * Asks for the passkey, then runs to the end. Closing the wallet after "handed over" doesn't stop it. After the
   * passkey the change has a page of its own.
   *
   * `page`, here and below: the one they're on. Leaving it before the passkey answers calls it off, and nothing after
   * that does. `then`: what the same yes is also for. It only happens once Stellar has the change, and what goes wrong
   * in it is thrown here, because the change itself is done.
   */
  change(want: Want, page?: AbortSignal, then?: (keys: Keys) => Promise<void>): Promise<void>
  /** They've seen how the last change ended. After leaving, this device forgets the wallet. */
  seen(): Promise<void>
  /** This device forgets the wallet. On Stellar nothing changes. */
  forgetWallet(): Promise<void>
  /** Adds 24 words as a key of their own. This device keeps a copy that only its passkey opens. */
  saveWords(words: string, page?: AbortSignal): Promise<void>
  /** Those words again, for as long as they're on screen. Asks for the passkey. `key`: which ones. */
  wordsAgain(key: string, page?: AbortSignal): Promise<string>
  /** They've seen the page that asks for a backup. It comes up by itself only once. */
  wordsAsked(): Promise<void>
  /** What a new device needs to ask to be let in. `on`: this device, in plain words. */
  invite(on?: string): Promise<Pairing>
  /** Waits for the new device's code. Nothing once the link's time is up, or `signal` ends it. `there`: is our server? */
  code(p: Pairing, signal: AbortSignal, there?: (is: boolean) => void): Promise<NewDevice | undefined>
  letIn(code: NewDevice, page?: AbortSignal): Promise<void>
  /** Whose wallet a link opens, as Stellar says it. */
  linked(p: Pairing): Promise<string | undefined>
  /** A new passkey on this device, for the wallet at `owner`. It's worth nothing until one of these three. */
  makeKey(owner: string): Promise<Fresh>
  /** On the new device: hands its code over, says its letters, and waits until it's in. */
  join(
    p: Pairing,
    fresh: Fresh,
    letters: (l: string) => Promise<void>,
    signal: AbortSignal,
    on?: string,
  ): Promise<void>
  /** Whose words these are, if they're backup words of ours. They stay in memory until `forget`. */
  whose(network: NetworkId, words: string): Promise<{ owner: string; done: boolean } | undefined>
  /** Lets this device in with those words. */
  restore(fresh: Fresh): Promise<void>
  /** This device moves to its new passkey. The old one still works until it's removed. */
  replace(fresh: Fresh, page?: AbortSignal): Promise<void>
  /** The renewals that wait for this wallet, as a file anyone can send from. Only those Stellar says it agreed to. */
  renewals(): Promise<string>
}
export type NewDevice = DeviceCode & { on?: string }

/** What this needs from the wallet it belongs to. */
interface Inside {
  passkeys: Passkeys
  server: OurServer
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
  show(w: Saved): Promise<void>
  nameOf(owner: string): string
  /** Reads what this device keeps again, and shows the next wallet, or the first page. */
  again(): Promise<void>
  /** If it's open for another site, it's closed first. */
  closes(w: Saved): Promise<void>
  /** This device is about to forget it. */
  leaving(w: Saved): void
  /** Something of theirs is on its way into the pool or a trade, or could still get there. */
  opening(): Promise<boolean>
}

const PACE = 1_500
/** How long Stellar may show nothing of a change before we say it didn't work, by what our server says about it. */
const SURE = { stopped: 6_000, unknown: 6_000, closed: 45_000, silent: 60_000 }
/** How far behind a finished change Stellar's public list may be. */
const LAG = 20_000
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
/** What makes keys from a secret. Fetched before anybody is asked for their face or finger. */
const signs = () => import('../keys/sign.ts')
const engine = () => import('../change/index.ts')

export function devices(p: Inside): Devices & { load(): void; forget(): void } {
  const { passkeys, server } = p
  /** Backup words someone typed on a new device, opened up. Never written anywhere. */
  let typed: { network: NetworkId; owner: string; guard: string; secret: Uint8Array } | undefined

  const forget = () => {
    typed?.secret.fill(0)
    typed = undefined
  }
  const here = () => {
    const w = p.get().wallet
    if (!w) throw new Error('No wallet')
    return w
  }
  const locked = ({ network, owner, guard }: Saved) => ({ network, owner, guard })
  /** Still the one on screen. They may have picked another while this one was busy. */
  const shown = (w: Saved) => {
    const now = p.get().wallet
    return !!now && walletId(now) === walletId(w)
  }
  /** What a wallet's change is doing, if that's the wallet they're looking at. */
  const put = (w: Saved, change: ChangeNow | undefined) => {
    if (shown(w)) p.set({ change })
  }
  /** As it's written down now. Another window can have added to it since this one last looked. */
  const written = (w: Saved) => p.stored.get().wallets.find((x) => walletId(x) === walletId(w))
  const know = async (w: Saved, more: (now: Saved) => Partial<Saved>) => {
    await p.stored.change((k) => ({
      ...k,
      wallets: k.wallets.map((x) => (walletId(x) === walletId(w) ? { ...x, ...more(x) } : x)),
    }))
    fresh()
    others?.postMessage('')
  }
  /** Shows the open wallet as it's written down. */
  const fresh = () => {
    const w = p.get().wallet
    const now = w && written(w)
    if (now) p.set({ wallet: now })
  }
  const named =
    (key: string, is: KeyNote['is'], more: Partial<KeyNote> = {}) =>
    (now: Saved): Partial<Saved> => ({ keys: { ...now.keys, [key]: { is, at: Date.now(), ...more } } })
  /** Clears it, unless another window is in the middle of its own. */
  const over = (w: Saved, at?: number) =>
    p.stored.change((k) => {
      const { [walletId(w)]: mine, ...changes } = k.changes ?? {}
      return mine && mine.at !== at ? k : { ...k, changes }
    })

  /** The other windows. One that's side by side with this one is never come back to, so it has to be told. */
  const others = globalThis.document && globalThis.BroadcastChannel && new BroadcastChannel(CHANGING)
  const note = async (w: Saved, c: Changing) => {
    await p.stored.change((k) => ({ ...k, changes: { ...k.changes, [walletId(w)]: c } }))
    others?.postMessage('')
  }

  /** Another window of this device is in the middle of a change. */
  const working = async () =>
    !!(await globalThis.navigator?.locks?.query())?.held?.some((l) => l.name === CHANGING)

  const health = async (w = here(), want?: Want) => {
    const [c, { stellar }] = await Promise.all([engine(), p.chain(w.network)])
    return c.health(stellar, server, locked(w), want)
  }

  async function add(w: Saved, by: Keys, code: DeviceCode) {
    const [{ addKey }, { stellar }] = await Promise.all([engine(), p.chain(w.network)])
    await p.closes(w)
    await addKey({ stellar, server, keys: by, wallet: locked(w), add: code })
    ended = Date.now()
  }

  /** One more key for this wallet, with this device's passkey. */
  const adds = (w: Saved, code: DeviceCode, page?: AbortSignal, first?: (by: Keys) => Promise<unknown>) => {
    const { asking, answered } = whileAsking(page)
    return p.withKeys(
      w.passkey,
      w.key,
      async (by) => {
        answered()
        await first?.(by)
        return add(w, by, code)
      },
      asking,
    )
  }

  /** The secret of backup words, for one passkey. `to`: that passkey's name and its public sealing key. */
  const copyOf = async (secret: Uint8Array, words: string, to: { key: string; public: Uint8Array }) => {
    const [{ sealTo }, { hex }] = await Promise.all([import('../chain/safe.ts'), import('../chain/value.ts')])
    return { copy: { to: to.key, sealed: hex(sealTo(to.public, secret, words)) } }
  }
  /** Which of its words this device can show again. */
  const opened = async (words: string, note: KeyNote | undefined, by: Keys) => {
    const { copy } = note ?? {}
    if (copy?.to !== nameOf(by)) return undefined
    const [{ unseal }, { fromHex }] = await Promise.all([
      import('../chain/safe.ts'),
      import('../chain/value.ts'),
    ])
    return unseal(fromHex(copy.sealed), by.sealing, words)
  }

  /**
   * It ended while nobody was looking, while this device was off, or it's still going on without this page. Stellar says
   * how. `step`: how far it was seen to come.
   */
  async function follow(c: Changing, step: Step = 'reading') {
    const w = here()
    // "It finishes by itself" only once our server says it has it.
    put(w, { ...c, step })
    const mine = () => shown(w) && p.get().change?.at === c.at
    const { achieved } = await engine()
    // Our server reads the newest block, and Stellar's public list runs a few behind. So one look proves nothing.
    let since = Date.now()
    let once = false
    while (mine()) {
      const told = c.id ? await server.changed(w.network, c.id).catch(() => 'silent' as const) : undefined
      const state = told === 'silent' ? told : (told?.state ?? 'unknown')
      if (state === 'running') {
        since = Date.now()
        if (mine() && p.get().change?.step === 'reading') put(w, { ...c, step: 'changing' })
      } else {
        const h = await health(w, c.want).catch(() => undefined)
        if (h && mine()) {
          if (h.stands === 'left') return hasLeft(w, c)
          if (achieved(c.want, h, c.at)) {
            // Whoever was cut off had until the block before. Looked at twice, a block apart, before it's called done.
            if (c.want.kind !== 'remove' || once) return finished(w, c)
            once = true
            await wait(TIME.block)
            continue
          }
          once = false
          // Another window is at it, so what our server says about it isn't the end of it.
          if (await working()) since = Date.now()
          else if (Date.now() - since > SURE[state]) {
            const reason = told !== 'silent' ? told?.reason : undefined
            return put(w, {
              ...c,
              step: 'changing',
              stopped: { ...(reason ?? { code: 'busy' }), open: h.stands === 'open' },
            })
          }
        }
      }
      await wait(PACE)
    }
  }

  /** When a change of a wallet, or a new key for one, last came through here. */
  let ended = 0
  async function finished(w: Saved, c: Changing) {
    ended = Date.now()
    if (c.want.kind === 'remove') {
      const { keys: gone } = c.want
      await know(w, (now) => {
        const all = Object.entries(now.keys ?? {})
        const stay = all.filter(([k]) => !gone.includes(k))
        const words = stay.length < all.length && !stay.some(([, k]) => k.is === 'words')
        return { keys: Object.fromEntries(stay), ...(words && now.words === 'saved' && { words: undefined }) }
      })
    }
    // Leaving stays written down until they've read it: this device still has to forget the wallet.
    if (c.want.kind !== 'leave') await over(w, c.at)
    put(w, { ...c, step: 'done' })
  }

  /** Whatever was being done, the address is someone's normal key now. Maybe a goodbye that was called off too late. */
  async function hasLeft(w: Saved, { id: _, ...c }: Changing) {
    const left: Changing = c.want.kind === 'leave' ? c : { ...c, want: { kind: 'leave', to: '' } }
    await note(w, left)
    await finished(w, left)
  }

  async function forgetWallet() {
    const w = here()
    p.leaving(w)
    await p.stored.change(({ current: _, ...k }) => ({
      ...k,
      wallets: k.wallets.filter((x) => walletId(x) !== walletId(w)),
    }))
    await p.again()
  }

  /** Follows a change that's written down, if this window isn't already at it. */
  function load() {
    const w = p.get().wallet
    const c = w && p.stored.get().changes?.[walletId(w)]
    if (c && p.get().change?.at !== c.at) void follow(c)
  }
  others?.addEventListener(
    'message',
    () =>
      void p.stored.read().then(() => {
        fresh()
        load()
      }),
  )

  return {
    load,
    forget,
    async health(want) {
      const w = here()
      let h = await health(w, want)
      /** Stellar's public list can be a few blocks behind what we just saw come through. */
      const early = () => Date.now() - ended < LAG
      // Open on purpose, while another window works on it, or too early to say. Neither is a reason to alarm anyone.
      while (
        // For another site it's open as long as they like, and its page says so.
        (h.stands === 'open' && !h.visit && (early() || (await working()))) ||
        (!h.keys.includes(w.key) && early())
      ) {
        await wait(TIME.block)
        h = await health(w, want)
      }
      // Another device can have saved new ones, or cut these off. Paper that opens nothing may not be called saved.
      const now = written(w)
      const { keys } = h
      const words = keys.some((k) => now?.keys?.[k]?.is === 'words')
        ? ('saved' as const)
        : keys.every((k) => k === now?.key || now?.keys?.[k])
          ? undefined
          : ('unknown' as const)
      if (now && now.words !== words && !early()) await know(w, () => ({ words }))
      return h
    },

    async change(asked, page, then) {
      const w = here()
      const { asking, answered } = whileAsking(page)
      // What this device added itself counts as seen, even if it isn't on Stellar's list yet. Unless nothing else stays.
      const known = asked.kind === 'remove' && !asked.rest ? Object.keys(w.keys ?? {}) : []
      const want: Want =
        asked.kind === 'remove' ? { ...asked, keep: [...new Set([w.key, ...known, ...asked.keep])] } : asked
      const [{ change }, { Unfinished }, { stellar }] = await Promise.all([
        engine(),
        import('../make/index.ts'),
        p.chain(w.network),
      ])
      if (want.kind === 'renew' && want.off) await server.callOff(w.network, want.off).catch(() => undefined)
      // Trying a goodbye again: the papers of the first one still work, so its number stays until there are new ones.
      const last = p.get().change
      const id = want.kind === 'leave' && last?.want.kind === 'leave' ? last.id : undefined
      let c: Changing = { owner: w.owner, want, at: Date.now(), ...(id && { id }) }
      /** We've stopped waiting, and it may still go through. */
      let goesOn = false
      let is = false
      await alone(() =>
        p.withKeys(
          w.passkey,
          w.key,
          async (keys) => {
            answered()
            put(w, { ...c, step: 'reading' })
            try {
              await p.closes(w)
              // It would land with a guard this wallet has just let go of.
              if (want.kind === 'leave' && (await p.opening()))
                throw new Unfinished({ code: 'not-allowed', detail: 'still-open' })
              await change({
                stellar,
                server,
                keys,
                wallet: locked(w),
                want,
                step: (step, alone) => step !== 'done' && put(w, { ...c, step, ...(alone && { alone }) }),
                keep: async (id) => {
                  c = { ...c, id }
                  await note(w, c)
                },
              })
              await finished(w, c)
              is = true
            } catch (e) {
              const reason: Reason =
                e instanceof Unfinished
                  ? e.reason
                  : { code: 'busy', detail: String((e as Error)?.message ?? e) }
              const h = await health(w).catch(() => undefined)
              if (h?.stands === 'left') return hasLeft(w, c)
              // Our server tries for longer than we do. Until it or Stellar says it's over, nobody may say it failed.
              goesOn = reason.code === 'busy' && !!c.id
              if (!goesOn)
                put(w, { ...c, step: 'changing', stopped: { ...reason, open: h?.stands === 'open' } })
            }
            if (is) await then?.(keys)
          },
          asking,
        ),
      )
      if (goesOn && shown(w)) void follow(c, p.get().change?.step)
    },

    async seen() {
      const c = p.get().change
      await over(here(), c?.at)
      p.set({ change: undefined })
      if (c?.want.kind === 'leave' && c.step === 'done') await forgetWallet()
    },
    forgetWallet,

    async saveWords(words, page) {
      const w = here()
      const [{ deviceCode }, { secretIn }, { keysOf }] = await Promise.all([
        engine(),
        import('../keys/words.ts'),
        signs(),
      ])
      const secret = secretIn(words)
      if (!secret) throw new Error('Not 24 words')
      const theirs = keysOf(secret)
      try {
        const code = deviceCode(theirs, w.guard)
        const key = nameOf(theirs)
        // Named first: if this page is closed now, the next look at Stellar still knows what this key is.
        await know(w, named(key, 'words'))
        await adds(w, code, page, async (by) => {
          const copy = await copyOf(secret, key, { key: w.key, public: by.sealing.publicKey })
          await know(w, named(key, 'words', copy))
        })
        await know(w, () => ({ words: 'saved' }))
      } finally {
        wipe(secret, theirs.signing, theirs.sealing)
      }
    },

    async wordsAgain(key, page) {
      const w = here()
      const [{ wordsOf }] = await Promise.all([import('../keys/words.ts'), import('../chain/safe.ts')])
      const { asking, answered } = whileAsking(page)
      return p.withKeys(
        w.passkey,
        w.key,
        async (by) => {
          answered()
          const secret = await opened(key, written(w)?.keys?.[key], by)
          if (!secret) throw new Error('No copy of these words here')
          try {
            return wordsOf(secret)
          } finally {
            wipe(secret)
          }
        },
        asking,
      )
    },

    async wordsAsked() {
      const w = here()
      if (!w.asked) await know(w, () => ({ asked: true }))
    },

    async invite(on) {
      const w = here()
      // This one first, so it's never the one left out.
      const known = { [w.key]: { is: 'passkey' as const, at: 0, ...(on && { on }) }, ...w.keys }
      return (await engine()).newPairing(
        w.network,
        w.guard,
        Object.entries(known).map(([key, k]) => ({ ...k, key })),
      )
    },

    async code(pairing, signal, there) {
      const { meetingPlace, openCode } = await engine()
      const ends = Date.now() + TIME.pairing
      while (!signal.aborted && Date.now() < ends) {
        const c = await server.codeAt(pairing.network, meetingPlace(pairing)).then(
          (x) => {
            there?.(true)
            return x
          },
          () => void there?.(false),
        )
        const code = c && openCode(pairing, c)
        if (code) return code
        await wait(PACE)
      }
      return undefined
    },

    async letIn(code, page) {
      const w = here()
      const { on, ...key } = code
      await know(w, named(nameOfPublic(key.key, key.to), 'passkey', { ...(on && { on }) }))
      await adds(w, key, page)
    },

    async linked({ network, guard }) {
      const { stellar, readGuard } = await p.chain(network)
      return (await readGuard(stellar, guard))?.owner
    },

    async makeKey(owner) {
      // First, or a new passkey could be left without a wallet.
      const { keysOf } = await signs()
      const { id, secret } = await passkeys.create(`Stillmine …${owner.slice(-4)}`)
      const keys = keysOf(secret)
      const key = nameOf(keys)
      wipe(secret, keys.signing, keys.sealing)
      return { passkey: id, key }
    },

    async join(pairing, fresh, letters, signal, on) {
      const { network, guard } = pairing
      const [c, { stellar, readGuard }] = await Promise.all([engine(), p.chain(network)])
      let same = Promise.resolve()
      const wallet = await p.withKeys(fresh.passkey, fresh.key, async (keys): Promise<Saved | undefined> => {
        const code = c.deviceCode(keys, guard)
        if (!(await server.leaveCode(network, c.meetingPlace(pairing), c.packCode(pairing, code, on))))
          throw new LinkUsed()
        same = letters(c.letters(guard, code))
        const ends = Date.now() + TIME.pairing
        while (!signal.aborted) {
          if (Date.now() > ends) throw new LinkOver()
          const state = await readGuard(stellar, guard).catch(() => undefined)
          if (state?.owner && state.keys.includes(fresh.key)) {
            // In the list isn't enough: it has to be able to change the wallet too.
            await c.standing({ stellar, server, keys, wallet: { network, guard, owner: state.owner } })
            const { owner } = state
            const notes = Object.fromEntries(
              (pairing.known ?? []).flatMap(({ key, at = 0, ...rest }): [string, KeyNote][] => {
                const whole = state.keys.find((k) => k.startsWith(key))
                return whole ? [[whole, { ...rest, at }]] : []
              }),
            )
            const words = Object.values(notes).some((k) => k.is === 'words')
            // Fewer known than there are: one of the others may be backup words.
            const all = state.keys.every((k) => k === fresh.key || k in notes)
            return {
              ...{ network, owner, guard, name: p.nameOf(owner), ...fresh, keys: notes },
              ...((words || !all) && { words: words ? ('saved' as const) : ('unknown' as const) }),
            }
          }
          await wait(PACE)
        }
        return undefined
      })
      if (!wallet) return
      // Whoever made the link can open this wallet too, so it only becomes theirs once they've said it is.
      ended = Date.now()
      await Promise.race([same, stopped(signal)])
      if (!signal.aborted) await p.show(wallet)
    },

    async whose(network, words) {
      forget()
      const [{ secretIn }, { keysOf }] = await Promise.all([import('../keys/words.ts'), signs()])
      const secret = secretIn(words)
      if (!secret) return undefined
      const keys = keysOf(secret)
      try {
        const [{ find }, { stellar }] = await Promise.all([import('../make/index.ts'), p.chain(network)])
        const found = await find(stellar, keys)
        if (!found) return undefined
        typed = { network, owner: found.owner, guard: found.guard, secret: Uint8Array.from(secret) }
        return { owner: found.owner, done: found.done }
      } finally {
        wipe(secret, keys.signing, keys.sealing)
      }
    },

    async restore(fresh) {
      if (!typed) throw new Error('What was typed is gone')
      const { network, owner, guard, secret } = typed
      const [{ deviceCode }, { keysOf }] = await Promise.all([engine(), signs()])
      const words = keysOf(secret)
      const key = nameOf(words)
      const [code, copy] = await p.withKeys(fresh.passkey, fresh.key, async (k) => [
        deviceCode(k, guard),
        await copyOf(secret, key, { key: fresh.key, public: k.sealing.publicKey }),
      ])
      const w: Saved = {
        ...{ network, owner, guard, name: p.nameOf(owner), ...fresh },
        words: 'saved',
        keys: { [key]: { is: 'words', at: 0, ...copy } },
      }
      try {
        await add(w, words, code)
      } finally {
        wipe(words.signing, words.sealing)
      }
      forget()
      await p.show(w)
    },

    async replace(fresh, page) {
      const w = here()
      const { deviceCode } = await engine()
      const moved: Record<string, KeyNote> = {}
      const code = await p.withKeys(fresh.passkey, fresh.key, (k) => deviceCode(k, w.guard), page)
      // Named first, like the words: if this page is closed now, it isn't a key nobody knows.
      await know(w, named(fresh.key, 'passkey'))
      await adds(w, code, page, async (by) => {
        // Only the passkey it moves away from can read the words it has, so the new one gets them now.
        for (const [key, note] of Object.entries(written(w)?.keys ?? {})) {
          const secret = await opened(key, note, by).catch(() => undefined)
          if (!secret) continue
          const copy = await copyOf(secret, key, { key: fresh.key, public: code.to })
          wipe(secret)
          moved[key] = { ...note, ...copy }
        }
      })
      await know(w, (now) => {
        const { [fresh.key]: _, ...keys } = named(w.key, 'passkey', { old: true })(now).keys ?? {}
        return { ...fresh, keys: { ...keys, ...moved } }
      })
    },

    async renewals() {
      const w = here()
      const [{ TransactionBuilder }, { stellar, readAccount, block }] = await Promise.all([
        import('@stellar/stellar-sdk'),
        p.chain(w.network),
      ])
      const [list, account, now] = await Promise.all([
        server.renewals(w.network, w.owner),
        readAccount(stellar, w.owner),
        block(stellar),
      ])
      // Only the account's own word counts, and the day written in the paper itself.
      const agreed = new Set(account.signers.map((s) => s.id))
      const real = list.flatMap(({ envelope }) => {
        const t = TransactionBuilder.fromXdr(envelope, stellar.network.passphrase) as Transaction
        // Stellar refuses one that somebody signed, and its hash doesn't show it.
        t.signatures.splice(0)
        const id = Array.from(t.hash(), (b) => b.toString(16).padStart(2, '0')).join('')
        const starts = t.ledgerBounds?.minLedger
        // Each counts once, however often our server sends it.
        return starts && agreed.delete(id) ? [{ envelope: t.toXdr(), starts }] : []
      })
      // Everything it agreed to is a renewal, but for the two ways to change it.
      if (!real.length || agreed.size > 2) throw new Error('Some of them are missing')
      return JSON.stringify(
        {
          what: 'Renewals for a Stillmine wallet. Anyone can send one to Stellar once its day has come, with any tool that submits a signed transaction. Any change to the wallet replaces them all.',
          address: w.owner,
          network: stellar.network.passphrase,
          saved: new Date().toISOString(),
          renewals: real.map((r) => ({
            from: new Date(Date.now() + Math.max(0, r.starts - now) * TIME.block).toISOString().slice(0, 10),
            block: r.starts,
            transaction: r.envelope,
          })),
        },
        null,
        2,
      )
    },
  }
}

const stopped = (signal: AbortSignal) =>
  new Promise<void>((done) =>
    signal.aborted ? done() : signal.addEventListener('abort', () => done(), { once: true }),
  )

/** Somebody else already answered this link. */
export class LinkUsed extends Error {
  override name = 'LinkUsed'
}
/** Nobody let this device in while the link lasted. */
export class LinkOver extends Error {
  override name = 'LinkOver'
}
