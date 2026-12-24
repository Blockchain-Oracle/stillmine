/**
 * The wallet on this device: which one it is, whether it's locked, and everything it's doing. Screens only show what
 * this says. It holds no secret: every payment asks the passkey again, and the bytes are wiped right after.
 */
import type { Found, Opened, Permission, Secret } from '../bring/index.ts'
import { NETWORKS, type NetworkId, TIME, USDC } from '../config/index.ts'
import { type Action, again, begin, isRunning, type Reason, type Send } from '../flow/action.ts'
import { type Engine, engine, type Judge, type Store } from '../flow/engine.ts'
import { type Keys, nameOf as keyName, sealingKey, signingKey, wipe } from '../keys/derive.ts'
import { PasskeyError, type Passkeys } from '../keys/passkey.ts'
import type { Agreed, Making, Step } from '../make/index.ts'
import type { Account } from '../read/index.ts'
import type { Prepared } from '../send/index.ts'
import { type LiveLine, type LiveMessage, liveLine, type OurServer } from '../server/index.ts'
import { type ChangeNow, type Changing, type Devices, devices } from './devices.ts'
import { shared } from './kept.ts'

export {
  type ChangeNow,
  type Fresh,
  type Health,
  LinkOver,
  LinkUsed,
  type NewDevice,
  type Want,
} from './devices.ts'

export interface Saved {
  network: NetworkId
  owner: string
  guard: string
  name: string
  /** Which passkey opens it, and the name its keys must have. Both public. */
  passkey: string
  key: string
  /** What its other keys are, for the ones this device saw. */
  keys?: Record<string, KeyNote>
  /** Missing: nobody wrote down backup words yet. `unknown`: it has keys this device knows nothing about. */
  words?: 'saved' | 'unknown'
}

/** What this device knows about one of its wallet's keys. */
export interface KeyNote {
  is: 'passkey' | 'words'
  /** When it was added. 0: before this device. */
  at: number
  /** The device it's on: "iPhone", "Chrome on Mac". */
  on?: string
  /** This device's own, until it moved to a new passkey. */
  old?: boolean
}

/** What this device remembers between visits. */
export interface Kept {
  wallets: Saved[]
  /** The owner's address of the one on screen. */
  current?: string
  /** One that isn't finished. Its old key inside is sealed to the passkey. */
  making?: Making & { passkey: string; key: string; step?: Step }
  /** A change that's running, or one whose end nobody has seen. */
  changing?: Changing
  /** When someone last used it. */
  used: number
}

export interface Keep {
  read(): Promise<Kept | undefined>
  write(k: Kept): Promise<void>
}

export type Phase = 'starting' | 'none' | 'checking-key' | 'making' | 'stopped' | 'locked' | 'open'

export interface State {
  phase: Phase
  wallet?: Saved
  /** While it's being made: where it is, and since when. */
  step?: Step
  since?: number
  /** Why making stopped, when we know. */
  stopped?: Reason
  /** An address they already had, from the moment they agreed until it's finished. */
  brings?: string
  /** Something that was handed over can still land until then, so it can't be undone before. */
  ends?: number
  /** Just finished. `still`: old permissions that appeared in the last moment. Missing if that couldn't be read. */
  made?: { brought: boolean; still?: Permission[] }
  /** A change to the wallet itself: a key, a coin, or leaving. */
  change?: ChangeNow
  actions: readonly Action[]
  /** The live line is up. */
  live: boolean
}

export type Received = Extract<LiveMessage, { type: 'received' }>

/** A payment Stellar would refuse, found out before the passkey was asked. */
export class WouldFail extends Error {
  override name = 'WouldFail'
  reason: Reason
  constructor(reason: Reason) {
    super(reason.detail ?? reason.code)
    this.reason = reason
  }
}

export interface Wallet extends Devices {
  get(): State
  watch(changed: () => void): () => void
  onReceived(f: (m: Received) => void): () => void
  start(): Promise<void>
  /** Makes a new passkey. Then `confirmKey` must read it a second, separate time. */
  create(network: NetworkId): Promise<void>
  confirmKey(): Promise<void>
  /** Picks up a wallet that wasn't finished. */
  carryOn(): Promise<void>
  /** Every address behind their old words or key. The secrets stay here, in memory, until `forget` or the end. */
  bring(network: NetworkId, typed: Secret): Promise<Account[]>
  /** Everything on one of those addresses. */
  look(owner: string): Promise<Found>
  /**
   * They've seen it and said yes. `create` then makes the passkey for this address. `dollars`: be able to receive
   * them too. `leave`: the trading pools to take their money out of.
   */
  agree(owner: string, what: { dollars: boolean; leave: string[] }): void
  /** Wipes what they typed. */
  forget(): void
  /** Back to the first page, for another passkey. Finished wallets stay saved. */
  startOver(): Promise<void>
  /**
   * Stops halfway with an address they already had, and leaves it as it was. "off": too late, it only needs finishing.
   * "too-early": something can still land.
   */
  undo(): Promise<'undone' | 'off' | 'too-early' | 'elsewhere'>
  /** Opens the wallet a passkey already has, on this network. "unfinished": its old key still works. */
  open(network: NetworkId): Promise<'open' | 'unfinished' | 'none'>
  unlock(): Promise<void>
  lock(): Promise<void>
  /** Someone is using it, so it stays open. */
  used(): void
  /**
   * The dry run. Asking again for the same payment gives the same answer for a while, so a screen can ask while
   * someone is still typing. Fails with `WouldFail` if Stellar would refuse it.
   */
  prepare(what: Send): Promise<Prepared>
  /** Asks for the passkey, then hands it over. Comes back with the action's number. */
  pay(p: Prepared): Promise<string>
  /** The same payment again, with the same number. If the first try turns out to have paid, it's looked up instead. */
  retry(a: Action): Promise<void>
}

/** Held by the one window that's making or undoing a wallet. */
const MAKING = 'stillmine-making'
const NOT_MAKING = {
  step: undefined,
  since: undefined,
  stopped: undefined,
  brings: undefined,
  ends: undefined,
  made: undefined,
} satisfies Partial<State>

export function createWallet(p: {
  keep: Keep
  store: Store
  passkeys: Passkeys
  server: OurServer
  base: string
}): Wallet {
  const { passkeys, server } = p
  const stored = shared(p.keep)
  let state: State = { phase: 'starting', actions: [], live: false }
  let line: LiveLine | undefined
  /** The new passkey, until it has been read twice. */
  let fresh: { network: NetworkId; passkey: string; key: string } | undefined
  /** What they typed, opened up. Never written anywhere. */
  let typed:
    | { network: NetworkId; all: Opened[]; seen?: Seen; yes?: { owner: string; what: Agreed } }
    | undefined
  type Seen = { found: Found; stays: string[] }
  const forget = () => {
    for (const a of typed?.all ?? []) a.secret.fill(0)
    typed = undefined
    more.forget()
  }
  /** The last dry run. Its number is good for one payment, so approving it empties this. */
  let ready: { key: string; at: number; answer: Promise<Prepared> } | undefined
  const watchers = new Set<() => void>()
  const receivers = new Set<(m: Received) => void>()

  const set = (next: Partial<State>) => {
    state = { ...state, ...next }
    for (const w of watchers) w()
  }
  const write = (next: Partial<Kept>) => stored.change((k) => ({ ...k, ...next }))
  /** Adds to what's known about the wallet being made. */
  const note = (more: Partial<NonNullable<Kept['making']>>) =>
    stored.change((k) => (k.making ? { ...k, making: { ...k.making, ...more } } : k))
  /** Stellar's library is large, so it only loads when something needs it. */
  const chain = async (network: NetworkId) => {
    const c = await import('../chain/index.ts')
    return { ...c, stellar: connected(network, c.connect) }
  }
  const lines = new Map<NetworkId, ReturnType<typeof import('../chain/index.ts').connect>>()
  const connected = (network: NetworkId, connect: typeof import('../chain/index.ts').connect) => {
    const s = lines.get(network) ?? connect(NETWORKS[network])
    lines.set(network, s)
    return s
  }
  const judge: Judge = async (network, proof, until) => {
    const c = await chain(network)
    return c.judge(c.stellar, proof, until)
  }
  const actions: Engine = engine({ server, judge, store: p.store })
  actions.watch(() => set({ actions: mine() }))
  const mine = () => actions.list().filter((a) => a.owner === state.wallet?.owner)

  /** Reads the passkey, and hands its keys to `use`. They're wiped whatever happens. */
  async function withKeys<T>(
    id: string | undefined,
    must: string | undefined,
    use: (k: Keys, passkey: string) => Promise<T> | T,
  ): Promise<T> {
    const { id: passkey, secret } = await passkeys.read(id)
    return keysFrom(passkey, secret, must, use)
  }
  async function keysFrom<T>(
    passkey: string,
    secret: Uint8Array,
    must: string | undefined,
    use: (k: Keys, passkey: string) => Promise<T> | T,
  ): Promise<T> {
    const signing = signingKey(secret)
    const sealing = sealingKey(secret)
    try {
      if (must && keyName({ signing, sealing }) !== must) throw new PasskeyError('wrong-passkey')
      return await use({ signing, sealing }, passkey)
    } finally {
      wipe(secret, signing, sealing)
    }
  }

  const show = async (w: Saved, made?: State['made']) => {
    await stored.change(({ making, ...k }) => ({
      ...k,
      // Another window may be halfway with another address.
      ...(making && making.owner !== w.owner && { making }),
      wallets: [w, ...k.wallets.filter((x) => x.owner !== w.owner)],
      current: w.owner,
      used: Date.now(),
    }))
    set({ ...NOT_MAKING, change: undefined, phase: 'open', wallet: w, made, actions: [] })
    listen()
  }
  const listen = () => {
    const w = state.wallet
    if (!w) return
    line ??= liveLine(p.base, {
      message: (m) => {
        if (m.type === 'action') actions.heard(m.id, m.report)
        else for (const f of receivers) f(m)
      },
      open: (live) => set({ live }),
    })
    line.watch([{ network: w.network, address: w.owner }])
    void actions.resume().then(() => set({ actions: mine() }))
    more.load()
  }

  const more = devices({
    ...{ passkeys, server, set, stored, chain, withKeys, show },
    get: () => state,
    nameOf: (owner) => nameOf(owner),
  })

  /** `number`: another try of a payment that already has one. "already" means that one has paid. */
  async function dryRun(w: Saved, what: Send, number?: Prepared['number']): Promise<Prepared | 'already'> {
    const [{ prepareSend }, c] = await Promise.all([import('../send/index.ts'), chain(w.network)])
    try {
      return await prepareSend(c.stellar, { guard: w.guard, owner: w.owner, what, ...(number && { number }) })
    } catch (e) {
      if (e instanceof c.Unexpected) throw new WouldFail({ code: 'unexpected', detail: e.message })
      if (!(e instanceof c.Refused)) throw e
      const why = c.whyRefused(e, w.guard, [c.coinContract(what.coin.id, c.stellar.network.passphrase)])
      if (why === 'already') return why
      throw new WouldFail(why)
    }
  }

  /** The name it has, or the next one. */
  const nameOf = (owner: string) => {
    const { wallets } = stored.get()
    return wallets.find((w) => w.owner === owner)?.name ?? `Account ${wallets.length + 1}`
  }

  /** Two windows making or undoing the same wallet would work against each other, so only one may. */
  async function alone<T>(work: () => Promise<T>): Promise<T | 'elsewhere'> {
    const locks = globalThis.navigator?.locks
    if (!locks) return asSaved(work)
    return locks.request(MAKING, { ifAvailable: true }, async (mine) => {
      if (mine) return asSaved(work)
      void elsewhere()
      return 'elsewhere' as const
    })
  }
  /** This window's copy may be old. If another one has started, finished or undone something since, that's shown instead. */
  async function asSaved<T>(work: () => Promise<T>): Promise<T | 'elsewhere'> {
    const which = (m = stored.get().making) => m && `${m.owner} ${m.guard}`
    const was = which()
    await stored.read()
    if (which() === was) return work()
    drop()
    await load()
    return 'elsewhere'
  }
  /** Nothing typed or half made in this window is kept. */
  const drop = () => {
    fresh = undefined
    forget()
  }
  /** Says so, and waits. When the other window finishes or closes, this one reads what came of it. */
  async function elsewhere() {
    drop()
    set({ phase: 'stopped', stopped: { code: 'busy', detail: 'other-window' } })
    await navigator.locks.request(MAKING, async () => {})
    await load()
  }

  /** Runs to the end, or stops somewhere safe. */
  async function make(keys: Keys) {
    const m = stored.get().making
    if (!m) return
    const brings = m.brought && m.owner
    const first = brings ? 'cleaning' : 'opening'
    set({ phase: 'making', step: m.step ?? first, since: Date.now(), stopped: undefined, brings })
    const reach = (step: Step) => {
      if (state.step === step) return
      set({ step })
      void note({ step })
    }
    try {
      const [{ finish, protectedNow }, { stellar }] = await Promise.all([
        import('../make/index.ts'),
        chain(m.network),
      ])
      const { still } = await finish({
        stellar,
        server,
        keys,
        making: m,
        step: reach,
        keep: async ({ ends }) => {
          await note({ ends })
          set({ ends })
        },
      })
      if (!(await protectedNow(stellar, m.owner, m.guard))) throw new Error('Not protected yet')
      const { network, owner, guard, passkey, key } = m
      await show(
        { network, owner, guard, name: nameOf(owner), passkey, key },
        { brought: !!m.brought, ...(still && { still }) },
      )
    } catch (e) {
      const { Unfinished } = await import('../make/index.ts')
      set({ phase: 'stopped', stopped: e instanceof Unfinished ? e.reason : undefined })
    }
  }

  /** What this device kept, and where that leaves us. */
  async function load() {
    const kept = await stored.read()
    const wallet = kept.wallets.find((w) => w.owner === kept.current)
    const idle = Date.now() - kept.used > TIME.lock
    const { making } = kept
    set({
      ...NOT_MAKING,
      phase: making ? 'stopped' : wallet ? (idle ? 'locked' : 'open') : 'none',
      wallet,
      step: making?.step,
      ends: making?.ends,
      brings: making?.brought && making.owner,
    })
    listen()
  }

  const dropMaking = () => stored.change(({ making: _, ...rest }) => rest)

  return {
    ...more,
    get: () => state,
    watch(changed) {
      watchers.add(changed)
      return () => watchers.delete(changed)
    },
    onReceived(f) {
      receivers.add(f)
      return () => receivers.delete(f)
    },

    async start() {
      if (state.phase !== 'starting') return
      await load()
      const held = await globalThis.navigator?.locks?.query()
      if (stored.get().making && held?.held?.some((l) => l.name === MAKING)) void elsewhere()
      setInterval(() => {
        const unused = Date.now() - stored.get().used > TIME.lock
        if (state.phase === 'open' && unused && !state.actions.some(isRunning)) set({ phase: 'locked' })
      }, 15_000)
    },

    async create(network) {
      const brings = typed?.network === network ? typed.yes?.owner : undefined
      // Someone with several addresses has to be able to tell their passkeys apart.
      const { id, secret } = await passkeys.create(brings ? `Stillmine …${brings.slice(-4)}` : 'Stillmine')
      const key = await keysFrom(id, secret, undefined, keyName)
      fresh = { network, passkey: id, key }
      set({ phase: 'checking-key', brings })
    },

    async bring(network, what) {
      forget()
      const { openedBy } = await import('../bring/index.ts')
      const all = await openedBy(NETWORKS[network], what)
      typed = { network, all }
      return all.map(({ secret: _, ...a }) => a)
    },

    async look(owner) {
      const network = typed?.network
      if (!network) throw new Error('Nothing was typed')
      const [{ look, permissionId }, { stellar }, known] = await Promise.all([
        import('../bring/index.ts'),
        chain(network),
        server.permissions(network, owner),
      ])
      const found = await look(stellar, owner, { known })
      const stays = found.permissions.filter((p) => p.stays && p.stays !== 'stranger').map(permissionId)
      if (typed) typed = { ...typed, seen: { found, stays } }
      return found
    },

    agree(owner, { dollars, leave }) {
      const seen = typed?.seen
      if (!typed || seen?.found.owner !== owner) throw new Error('Nobody has looked at this address')
      const add = dollars && seen.found.dollars === 'fits' ? [USDC[typed.network]] : []
      const coins = [...seen.found.coins.map((c) => c.id), ...add]
      typed = { ...typed, yes: { owner, what: { coins, leave, stays: seen.stays } } }
    },

    forget,

    async confirmKey() {
      const f = fresh
      if (!f) return
      await withKeys(f.passkey, f.key, async (keys) => {
        const [{ begin: start }, { stellar }] = await Promise.all([
          import('../make/index.ts'),
          chain(f.network),
        ])
        const yes = typed?.yes
        const secret = yes && typed?.all.find((a) => a.address === yes.owner)?.secret
        if (state.brings && !secret) throw new Error('What was typed is gone')
        const making = start(stellar, keys, Date.now(), secret && yes && { secret, ...yes.what })
        await alone(async () => {
          await write({ making: { ...making, passkey: f.passkey, key: f.key } })
          // From here the old key is sealed to the passkey, so the words aren't needed anymore.
          drop()
          await make(keys)
        })
      })
    },

    async carryOn() {
      const m = stored.get().making
      if (m) await withKeys(m.passkey, m.key, (keys) => alone(() => make(keys)))
    },

    async startOver() {
      drop()
      await alone(async () => {
        await dropMaking()
        set({ ...NOT_MAKING, phase: 'none' })
      })
    },

    async undo() {
      const m = stored.get().making
      if (!m) return 'undone'
      const [{ undo }, { stellar }] = await Promise.all([import('../make/index.ts'), chain(m.network)])
      return withKeys(m.passkey, m.key, (keys) =>
        alone(async () => {
          const how = await undo({ stellar, keys, making: stored.get().making ?? m })
          if (how !== 'undone') return how
          await dropMaking()
          set({ ...NOT_MAKING, phase: 'none' })
          return how
        }),
      )
    },

    async open(network) {
      return withKeys(undefined, undefined, async (keys, passkey) => {
        const [{ find }, { stellar }] = await Promise.all([import('../make/index.ts'), chain(network)])
        const found = await find(stellar, keys)
        if (!found) return 'none'
        const { owner, guard, done, alone } = found
        if (!done) return 'unfinished'
        const key = keyName(keys)
        const before = stored.get().wallets.find((w) => w.owner === owner)
        await show({
          ...(before ?? (!alone && { words: 'unknown' as const })),
          ...{ network, owner, guard, name: nameOf(owner), passkey, key },
        })
        return 'open'
      })
    },

    async unlock() {
      const w = state.wallet
      if (!w) return
      await withKeys(w.passkey, w.key, () => undefined)
      await write({ used: Date.now() })
      set({ phase: 'open' })
    },

    async lock() {
      set({ phase: 'locked' })
      await write({ used: 0 })
    },

    used() {
      if (state.phase === 'open' && Date.now() - stored.get().used > 30_000) void write({ used: Date.now() })
    },

    prepare(what) {
      const w = state.wallet as Saved
      const key = [w.network, w.owner, what.coin.id, what.amount, what.to].join()
      if (ready?.key === key && Date.now() - ready.at < TIME.prepared) return ready.answer
      const answer = dryRun(w, what).then((p) => {
        // A new number can't have been used. If the guard ever says so, nothing is signed.
        if (p === 'already') throw new WouldFail({ code: 'other', detail: 'A new number was already used' })
        return p
      })
      ready = { key, at: Date.now(), answer }
      // A failure isn't kept: the next look should ask again.
      answer.catch(() => {
        if (ready?.answer === answer) ready = undefined
      })
      return answer
    },

    async pay(prepared) {
      const w = state.wallet as Saved
      const [{ approve }, { stellar, block }] = await Promise.all([
        import('../send/index.ts'),
        chain(w.network),
      ])
      // Asked for while the person looks at the prompt, so it costs no time.
      const newest = block(stellar).catch(() => prepared.block)
      const job = await withKeys(w.passkey, w.key, async (k) =>
        approve(stellar, prepared, w.guard, k, Math.max(prepared.block, await newest)),
      )
      ready = undefined
      await actions.start(begin({ network: w.network, owner: w.owner, what: prepared.what, job }, Date.now()))
      return job.id
    },

    async retry(a) {
      const w = state.wallet as Saved
      const [{ approve, numberIn }, { stellar }] = await Promise.all([
        import('../send/index.ts'),
        chain(w.network),
      ])
      const ready = await dryRun(w, a.what, numberIn(a.job.proof))
      if (ready === 'already') return actions.heard(a.id, { type: 'already' })
      const job = await withKeys(w.passkey, w.key, (k) => approve(stellar, ready, w.guard, k, ready.block))
      await actions.start(again(a, job, Date.now()))
    },
  }
}
