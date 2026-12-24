/**
 * The wallet on this device: which one it is, whether it's locked, and everything it's doing. Screens only show what
 * this says. It holds no secret: every payment asks the passkey again, and the bytes are wiped right after.
 */
import { NETWORKS, type NetworkId, TIME } from '../config/index.ts'
import { type Action, again, begin, isRunning, type Reason, type Send } from '../flow/action.ts'
import { type Engine, engine, type Judge, type Store } from '../flow/engine.ts'
import { fingerprint, sealingKey, signingKey, wipe } from '../keys/derive.ts'
import { PasskeyError, type Passkeys } from '../keys/passkey.ts'
import type { Making, Step } from '../make/index.ts'
import type { Prepared } from '../send/index.ts'
import { type LiveLine, type LiveMessage, liveLine, type OurServer } from '../server/index.ts'

export interface Saved {
  network: NetworkId
  owner: string
  guard: string
  name: string
  /** Which passkey opens it, and the fingerprint its key must have. Both public. */
  passkey: string
  key: string
}

/** What this device remembers between visits. */
export interface Kept {
  wallets: Saved[]
  /** The owner's address of the one on screen. */
  current?: string
  /** One that isn't finished. Its old key inside is sealed to the passkey. */
  making?: Making & { passkey: string; key: string; step?: Step }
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

export interface Wallet {
  get(): State
  watch(changed: () => void): () => void
  onReceived(f: (m: Received) => void): () => void
  start(): Promise<void>
  /** Makes a new passkey. Then `confirmKey` must read it a second, separate time. */
  create(network: NetworkId): Promise<void>
  confirmKey(): Promise<void>
  /** Picks up a wallet that wasn't finished. */
  carryOn(): Promise<void>
  /** Back to the first page, for another passkey. Finished wallets stay saved. An unfinished one has no money of theirs. */
  startOver(): Promise<void>
  /** Opens the wallet a passkey already has. False if it has none on this network. */
  open(network: NetworkId): Promise<boolean>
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

const EMPTY: Kept = { wallets: [], used: 0 }

export function createWallet(p: {
  keep: Keep
  store: Store
  passkeys: Passkeys
  server: OurServer
  base: string
}): Wallet {
  const { keep, passkeys, server } = p
  let kept = EMPTY
  let state: State = { phase: 'starting', actions: [], live: false }
  let line: LiveLine | undefined
  /** The new passkey, until it has been read twice. */
  let fresh: { network: NetworkId; passkey: string; key: string } | undefined
  /** The last dry run. Its number is good for one payment, so approving it empties this. */
  let ready: { key: string; at: number; answer: Promise<Prepared> } | undefined
  const watchers = new Set<() => void>()
  const receivers = new Set<(m: Received) => void>()

  const set = (next: Partial<State>) => {
    state = { ...state, ...next }
    for (const w of watchers) w()
  }
  const write = async (next: Partial<Kept>) => {
    kept = { ...kept, ...next }
    await keep.write(kept)
  }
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
  type Keys = { signing: ReturnType<typeof signingKey>; sealing: ReturnType<typeof sealingKey> }
  async function keysFrom<T>(
    passkey: string,
    secret: Uint8Array,
    must: string | undefined,
    use: (k: Keys, passkey: string) => Promise<T> | T,
  ): Promise<T> {
    const signing = signingKey(secret)
    const sealing = sealingKey(secret)
    try {
      if (must && fingerprint(signing.publicKey) !== must) throw new PasskeyError('wrong-passkey')
      return await use({ signing, sealing }, passkey)
    } finally {
      wipe(secret, signing, sealing)
    }
  }

  const show = async (w: Saved) => {
    const { making: _, ...rest } = kept
    kept = {
      ...rest,
      wallets: [w, ...kept.wallets.filter((x) => x.owner !== w.owner)],
      current: w.owner,
      used: Date.now(),
    }
    await keep.write(kept)
    set({ phase: 'open', wallet: w, step: undefined, since: undefined, stopped: undefined, actions: [] })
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
  }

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
  const nameOf = (owner: string) =>
    kept.wallets.find((w) => w.owner === owner)?.name ?? `Account ${kept.wallets.length + 1}`

  /** Runs to the end, or stops somewhere safe. */
  async function make(keys: Keys) {
    const m = kept.making
    if (!m) return
    set({ phase: 'making', step: m.step ?? 'opening', since: Date.now(), stopped: undefined })
    const reach = (step: Step) => {
      if (state.step === step) return
      set({ step })
      if (kept.making) void write({ making: { ...kept.making, step } })
    }
    try {
      const [{ finish, protectedNow }, { stellar }] = await Promise.all([
        import('../make/index.ts'),
        chain(m.network),
      ])
      await finish({ stellar, server, keys, making: m, step: reach })
      if (!(await protectedNow(stellar, m.owner, m.guard))) throw new Error('Not protected yet')
      await show({
        network: m.network,
        owner: m.owner,
        guard: m.guard,
        name: nameOf(m.owner),
        passkey: m.passkey,
        key: m.key,
      })
    } catch (e) {
      const { Unfinished } = await import('../make/index.ts')
      set({ phase: 'stopped', stopped: e instanceof Unfinished ? e.reason : undefined })
    }
  }

  return {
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
      kept = (await keep.read().catch(() => undefined)) ?? EMPTY
      const wallet = kept.wallets.find((w) => w.owner === kept.current)
      const idle = Date.now() - kept.used > TIME.lock
      const phase = kept.making ? 'stopped' : wallet ? (idle ? 'locked' : 'open') : 'none'
      set({ phase, wallet, step: kept.making?.step })
      listen()
      setInterval(() => {
        const unused = Date.now() - kept.used > TIME.lock
        if (state.phase === 'open' && unused && !state.actions.some(isRunning)) set({ phase: 'locked' })
      }, 15_000)
    },

    async create(network) {
      const { id, secret } = await passkeys.create('Stillmine')
      const key = await keysFrom(id, secret, undefined, (k) => fingerprint(k.signing.publicKey))
      fresh = { network, passkey: id, key }
      set({ phase: 'checking-key' })
    },

    async confirmKey() {
      const f = fresh
      if (!f) return
      await withKeys(f.passkey, f.key, async (keys) => {
        const [{ begin: start }, { stellar }] = await Promise.all([
          import('../make/index.ts'),
          chain(f.network),
        ])
        await write({ making: { ...start(stellar, keys, Date.now()), passkey: f.passkey, key: f.key } })
        fresh = undefined
        await make(keys)
      })
    },

    async carryOn() {
      const m = kept.making
      if (m) await withKeys(m.passkey, m.key, make)
    },

    async startOver() {
      fresh = undefined
      const { making: _, ...rest } = kept
      kept = rest
      await keep.write(kept)
      set({ phase: 'none', step: undefined, since: undefined, stopped: undefined })
    },

    async open(network) {
      return withKeys(undefined, undefined, async (keys, passkey) => {
        const [{ find }, { stellar }] = await Promise.all([import('../make/index.ts'), chain(network)])
        const found = await find(stellar, keys)
        if (!found) return false
        const key = fingerprint(keys.signing.publicKey)
        await show({ network, ...found, name: nameOf(found.owner), passkey, key })
        return true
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
      if (state.phase === 'open' && Date.now() - kept.used > 30_000) void write({ used: Date.now() })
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
        approve(stellar, prepared, w.guard, k.signing, Math.max(prepared.block, await newest)),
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
      const job = await withKeys(w.passkey, w.key, (k) =>
        approve(stellar, ready, w.guard, k.signing, ready.block),
      )
      await actions.start(again(a, job, Date.now()))
    },
  }
}
