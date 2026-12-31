/**
 * The wallet on this device: which one it is, whether it's locked, and everything it's doing. Screens only show what
 * this says. It holds no secret: every payment asks the passkey again, and the bytes are wiped right after.
 */

import { msg } from '@lingui/core/runtime-macro'
import type { Transaction } from '@stellar/stellar-sdk'
import type { Coming } from '../across/coming.ts'
import { wants } from '../alerts/index.ts'
import { turnOf } from '../bring/count.ts'
import type { Found, Opened, Permission, Secret } from '../bring/index.ts'
import type { Stellar } from '../chain/index.ts'
import type { Asked, OldKey } from '../chain/oldkey.ts'
import {
  FIRST_NETWORK,
  minuteIn,
  minuteOf,
  NETWORKS,
  type NetworkId,
  ROUNDS,
  THEIRS,
  TIME,
  USDC,
} from '../config/index.ts'
import type { Priced } from '../earn/check.ts'
import {
  type Action,
  again,
  type Bet,
  begin,
  type Earn,
  isDue,
  isPriced,
  isRunning,
  type Job,
  needsHelper,
  needsLastLook,
  openLike,
  type Reason,
  type Send,
  type Swap,
  type Trade,
  type Way,
  type What,
} from '../flow/action.ts'
import { type Engine, engine, type GoOn, type Judge, type Store } from '../flow/engine.ts'
import { helperSeed, type Keys, nameOf as keyName, wipe } from '../keys/derive.ts'
import { PasskeyError, type Passkeys } from '../keys/passkey.ts'
import type { Agreed, Deposit, Making, Print, Step, Theirs } from '../make/index.ts'
import type { Person } from '../people/index.ts'
import type { Take } from '../people/links.ts'
import { followed, inNetwork, type Prefs, withDefaults } from '../prefs/index.ts'
import { hasOwnServers, placeOf, setServers } from '../reach.ts'
import type { Account } from '../read/index.ts'
import { type Rooms, roomsWith } from '../rounds/rooms.ts'
import { say } from '../say.ts'
import type { Prepared } from '../send/index.ts'
import type { Cancelled, Held, Took } from '../send/link.ts'
import type { Stranded } from '../send/onward.ts'
import {
  type Hears,
  type LiveLine,
  type LiveMessage,
  liveLine,
  type Nearby,
  type OurServer,
} from '../server/index.ts'
import type { NameWhy } from '../social/names.ts'
import type { Said } from '../social/say.ts'
import type { Route } from '../swap/index.ts'
import { dollarIn, dollarsFor } from '../trade/check.ts'
import { type ChangeNow, type Changing, type Devices, devices } from './devices.ts'
import { shared } from './kept.ts'
import { markOf, newMarks } from './marks.ts'
import { type Asks, type Outside, TheirsError, type TheirWallet } from './outside.ts'
import { type OnPhones, type PhoneNow, phones } from './phone.ts'
import { type KeptSites, type OnSites, onSites, type SitesNow } from './sites.ts'

export type { Prepared } from '../send/index.ts'
export {
  type ChangeNow,
  type Fresh,
  type Health,
  LinkOver,
  LinkUsed,
  type NewDevice,
  type Want,
} from './devices.ts'
export { isNear } from './near.ts'
export * from './outside.ts'
export type { PhoneNow } from './phone.ts'
export { askId, type SiteNow, type SitesNow, type VisitNow, type YesNow } from './sites.ts'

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
  /** They've been asked for a backup, on a page of its own. From then on it only waits on Home. */
  asked?: boolean
  /** It was somebody's address before, with a key of its own. That key is off now. */
  brought?: boolean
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
  /**
   * Backup words made or typed here, so they can be seen again. Sealed to the passkey of the key named in `to`, and
   * nothing else opens it. It never leaves this device.
   */
  copy?: { to: string; sealed: string }
}

/** An address somebody connected from their own wallet. We can see it, as anyone can, and nothing about it has changed. */
export interface Looking {
  network: NetworkId
  owner: string
  by: Theirs
  at: number
}

/** What this device remembers between visits. */
export interface Kept extends KeptSites {
  wallets: Saved[]
  /** The one on screen, by `walletId`. */
  current?: string
  /** The one they used last on each network, by `walletId`. */
  last?: Partial<Record<NetworkId, string>>
  prefs?: Partial<Prefs>
  people?: Person[]
  /** One that isn't finished. Its old key inside is sealed to the passkey. */
  making?: Making & {
    passkey: string
    key: string
    step?: Step
    waits?: Reason
    /** What our server is doing for it right now, with the wallet on their phone. */
    there?: 'switch' | 'undo'
    /** What this device agreed to before it handed the switch over. */
    prints?: Print[]
  }
  /** A connection somebody is about to say yes to on their phone. A page closed meanwhile finds it again. */
  phone?: { network: NetworkId; id: string }
  /** One they connected and haven't switched. On screen when `current` names it, or when there's nothing else. */
  looking?: Looking
  /** The network they went over to, where they have no wallet yet. */
  away?: NetworkId
  /** Changes that are running, or whose end nobody has seen. One for each wallet, by `walletId`. */
  changes?: Record<string, Changing>
  /** When someone last used it. */
  used: number
  /** What the marks in a phone's messages are made with. Nobody else has it, our server neither. */
  marks?: string
}

/** One address can have a wallet on both networks, so it takes both to name one. */
export const walletId = (w: Pick<Saved, 'network' | 'owner'>) => `${w.network} ${w.owner}`

export interface Keep {
  read(): Promise<Kept | undefined>
  write(k: Kept): Promise<void>
}

/**
 * `looking`: at an address that's still opened by its owner's own wallet. `visiting`: on a network where they have no
 * wallet. Everything there can be seen, and whatever needs one leads to making it.
 */
export type Phase =
  | 'starting'
  | 'none'
  | 'looking'
  | 'visiting'
  | 'checking-key'
  | 'making'
  | 'stopped'
  | 'locked'
  | 'open'

export interface State {
  phase: Phase
  wallet?: Saved
  /** Every wallet on this device. */
  wallets: readonly Saved[]
  prefs: Prefs
  /** People they saved, on every network. */
  people: readonly Person[]
  /** Where a new wallet goes, and what the first page is about. */
  network: NetworkId
  /** Making or opening another one, with wallets to go back to. */
  adding?: boolean
  /** While it's being made: where it is, and since when. */
  step?: Step
  since?: number
  /** Why making stopped, when we know. */
  stopped?: Reason
  /** An address they already had, from the moment they agreed until it's finished. */
  brings?: string
  /** The address that's being made or switched, from the first moment it's known until it's finished. */
  makes?: string
  /** The address they connected, whether or not it's on screen. */
  looking?: Looking
  /**
   * While they're `visiting`: the wallet they came from, over there. A wallet made on one network has no key on the other,
   * so nobody may be handed this address: what's sent to it there is lost.
   */
  visits?: Pick<Saved, 'network' | 'owner' | 'name'>
  /** The wallet that has the old key of the address being brought in. Missing when its words were typed. */
  by?: Theirs
  /** The yes that wallet has to give next. */
  asks?: Asks
  /** Connecting a wallet on a phone. */
  phone?: PhoneNow
  /** The address of a new wallet that waits for XLM of its owner's own. */
  waits?: string
  /** Something that was handed over can still land until then, so it can't be undone before. */
  ends?: number
  /** Just finished. `still`: old permissions that appeared in the last moment. Missing if that couldn't be read. */
  made?: { brought: boolean; still?: Permission[] }
  /** A change to the wallet itself: a key, a coin, or leaving. */
  change?: ChangeNow
  /** Other sites it's connected to, and what they're asking for. */
  sites?: SitesNow
  actions: readonly Action[]
  /** The live line is up. */
  live: boolean
}

export type Received = Extract<LiveMessage, { type: 'received' }>

/** Asked for once more, but an earlier try of it did go through. `id`: which one, so the page can show it. */
export class Happened extends Error {
  override name = 'Happened'
  id: string
  constructor(id: string) {
    super('It already happened')
    this.id = id
  }
}

/** A payment Stellar would refuse, found out before the passkey was asked. */
export class WouldFail extends Error {
  override name = 'WouldFail'
  reason: Reason
  constructor(reason: Reason) {
    super(reason.detail ?? reason.code)
    this.reason = reason
  }
}

export interface Wallet extends Devices, OnPhones, OnSites {
  get(): State
  watch(changed: () => void): () => void
  /** `sure`: Stellar says so too. If not, it's only a reason to look again. */
  onReceived(f: (m: Received, landed?: number) => void): () => void
  /** Dollars from another network, each time our server sees them get further. */
  onComing(f: (network: NetworkId, owner: string, c: Coming) => void): () => void
  /** Rounds of Up or Down as they happen. Anybody may look, also without a wallet. */
  rooms: Rooms
  start(): Promise<void>
  /** Makes a new passkey. Then `confirmKey` must read it a second, separate time. */
  create(network: NetworkId): Promise<void>
  confirmKey(): Promise<void>
  /** Picks up a wallet that wasn't finished. */
  carryOn(): Promise<void>
  /** What's on the address that `waits`. Nothing until the first payment is there. */
  deposit(): Promise<Deposit | undefined>
  /** Somebody else's wallets in this browser. None where there's no way to reach them. */
  theirWallets(): Promise<TheirWallet[]>
  /** Asks one of them for the address it shows. From then on we look at it. Fails with `TheirsError`. */
  connect(network: NetworkId, by: TheirWallet): Promise<void>
  /** Stops looking at the address they connected. */
  disconnect(): Promise<void>
  /** Back to the address they connected. */
  lookAgain(): Promise<void>
  /**
   * Opens their wallet for the yes that's waited for. Called from a press: some wallets need one to open. `again`: its
   * window was closed without a word, so no answer will come from the first one.
   */
  answer(again?: boolean): Promise<void>
  /** They'd rather not go on. It stops where it is, and can be carried on or undone. */
  stopAsking(): void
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
  /**
   * Opens the wallet a passkey already has, on this network, or carries on with a new one it never finished.
   * "unfinished": an address they brought, whose own words are still its key.
   */
  open(network: NetworkId): Promise<'open' | 'unfinished' | 'none'>
  unlock(): Promise<void>
  lock(): Promise<void>
  /** Someone is using it, so it stays open. */
  used(): void
  /**
   * Shows another wallet of this device. What the last one was doing carries on. `once`: only in this window, and the
   * next one opens with the wallet they chose themselves.
   */
  pick(w: Pick<Saved, 'network' | 'owner'>, how?: { once: boolean }): Promise<void>
  /** Over to the other network: the wallet they used there last. When they have none there, they visit it. */
  turn(to: NetworkId): Promise<void>
  /** The first page again, for one more wallet. */
  add(network?: NetworkId): void
  /** Back to the wallet they came from. */
  back(): Promise<void>
  rename(name: string): Promise<void>
  /**
   * Lets people see their page, under this name, or by their address when it's empty. Signed with their quantum-safe
   * key. Says why a name can't be theirs. Nothing: it's done.
   */
  showPage(name: string, here?: AbortSignal): Promise<NameWhy | undefined>
  /** Takes it down at once. Without a pass on this device it's signed. */
  hidePage(here?: AbortSignal): Promise<void>
  /** Follows somebody, or not anymore. Only their number of followers leaves this device. */
  follow(person: string): Promise<void>
  /** Every address on this device and every site they connected, for the messages a closed app gets. */
  hears(): Promise<Hears>
  /** Which address a message is about, and which of its sites. Nothing: neither is on this phone anymore. */
  heard(mark: string): Promise<(Pick<Saved, 'network' | 'owner'> & { site?: string }) | undefined>
  /** Changes what they chose. A function gets what's there now, which another window may have changed. */
  prefer(change: Partial<Prefs> | ((p: Prefs) => Partial<Prefs>)): Promise<void>
  /** Saves someone, or changes them: one address has one name on each network. */
  savePerson(p: Person): Promise<void>
  forgetPerson(p: Pick<Person, 'network' | 'address'>): Promise<void>
  /**
   * The dry run. Asking again for the same payment gives the same answer for a while, so a screen can ask while
   * someone is still typing. Fails with `WouldFail` if Stellar would refuse it. A swap gets a new price every time, and
   * takes the number of one that stopped while that could still happen (`openLike`): `of`, when it's another try of that one. The same goes for
   * lending and borrowing. Fails with `Happened` if it did.
   */
  prepare(what: What, of?: string): Promise<Prepared>
  /**
   * What so much of one coin brings in another, and the way there. `exactly`: `units` is what they want to get, and the
   * answer says what that costs. Nothing: nobody trades these two, or that much.
   */
  route(
    p: { give: string; get: string; units: bigint; exactly?: boolean },
    signal?: AbortSignal,
  ): Promise<Route | undefined>
  /** What the same amount brings on Stellar's own market, to hold the exchange's price against. */
  elsewhere(
    p: { give: string; get: string; units: bigint },
    signal?: AbortSignal,
  ): Promise<bigint | undefined>
  /** What the pool itself thinks its coins cost. That decides when what they put down is sold. */
  poolPrices(oracle: string): Promise<Record<string, Priced | undefined>>
  /** What the pool would pay on top right now, in its own coin's smallest units. */
  rewards(ids: number[]): Promise<bigint>
  /** Reads what other windows of this browser have paid since. */
  catchUp(): Promise<void>
  /**
   * Asks for the passkey, then hands it over. Comes back with the action's number. `here`: the page they're on. Once
   * that ends, nothing is asked, signed or sent any more.
   */
  pay(p: Prepared, here?: AbortSignal): Promise<string>
  /**
   * Swaps into a coin this wallet has never held. One yes does both: the coin is added, and as soon as Stellar has it
   * the price is asked again and the swap goes. Never for less than `what.least`, which is what they read. Gives back the
   * swap's number. Nothing, when the coin couldn't be added: `change` says why. `WouldFail`, when it was, and the swap
   * can't happen any more.
   */
  swapInto(what: Swap, page?: AbortSignal): Promise<string | undefined>
  /** The same for what the pool gives: a loan, or what it pays on top, in a coin this wallet has never held. */
  earnInto(what: Earn, page?: AbortSignal): Promise<string | undefined>
  /** The same for a bet, by somebody who has never held the dollars a round pays in. */
  betInto(what: Bet, page?: AbortSignal): Promise<string | undefined>
  /** The same for a trade, whose market works in dollars they've never held. */
  tradeInto(what: Trade, page?: AbortSignal): Promise<string | undefined>
  /** The same payment again, with the same number. If the first try turns out to have paid, it's looked up instead. */
  retry(a: Action, here?: AbortSignal): Promise<void>
  /** An exchange didn't take it: try once more, or bring it back. Asks for the passkey only if nothing else can. */
  choose(a: Action, way: Way): Promise<void>
  /** Fetches back a payment only the public record still knows about. `false`: another device sent it. */
  fetchBack(s: Stranded, here?: AbortSignal): Promise<boolean>
  /** The key inside a link they sent, if this page still knows it. */
  linkKey(number: string): Uint8Array | undefined
  /** The same, made again with the passkey. Nothing: another device sent it. */
  makeLink(s: Sent, here?: AbortSignal): Promise<Uint8Array | undefined>
  /** Cancels a link. Asks for the passkey. */
  takeBack(s: Sent & { coin: string; units: bigint }, here?: AbortSignal): Promise<Cancelled | 'elsewhere'>
  /** What's behind a link somebody opened. Nothing: Stellar knows of no money there, or not yet. */
  behind(t: Take, signal?: AbortSignal): Promise<Held | undefined>
  /** Takes it into the wallet on screen. The link is all it needs, so no passkey is asked for. */
  take(t: Take, held: Held): Promise<Took>
}
/** Money they sent by link: its address, and the number its key is made from. */
export interface Sent {
  address: string
  number: string
}

/** What their wallet should sign couldn't even be made. That's never the other wallet's doing. */
class NotBuilt extends Error {
  why: unknown
  constructor(why: unknown) {
    super('Not built')
    this.why = why
  }
}

/** Held by the one window that's making or undoing a wallet. */
const MAKING = 'stillmine-making'
/** Between two tries to bring home a link whose date has passed. */
const HOMEWARD = 60_000
/** Reasons a new wallet waits for its owner's own XLM: nobody gives it any, or it has too little. */
const wantsMoney = ({ code, detail }: Reason) =>
  code === 'too-little' || detail === 'none-left' || detail === 'none-today'

/** Nothing under way, for another wallet on screen. */
const NOTHING_ON = {
  visits: undefined,
  change: undefined,
  sites: undefined,
  step: undefined,
  since: undefined,
  stopped: undefined,
  brings: undefined,
  makes: undefined,
  by: undefined,
  asks: undefined,
  waits: undefined,
  ends: undefined,
  made: undefined,
} satisfies Partial<State>

export function createWallet(p: {
  keep: Keep
  store: Store
  passkeys: Passkeys
  server: OurServer
  base: string
  outside?: Outside
  /** Sites in the same browser. Only an extension has any. */
  nearby?: Nearby
}): Wallet {
  const { passkeys, server, outside, nearby } = p
  const stored = shared(p.keep)
  let state: State = {
    ...{ phase: 'starting', actions: [], live: false },
    ...{ wallets: [], people: [], prefs: withDefaults(), network: FIRST_NETWORK },
  }
  let line: LiveLine | undefined
  /** The new passkey, until it has been read twice. */
  let fresh: { network: NetworkId; passkey: string; key: string } | undefined
  /** What they typed, opened up. Never written anywhere. Or the address they connected, which has no secret here. */
  let typed:
    | {
        network: NetworkId
        all: Opened[]
        by?: Theirs
        seen?: Seen
        yes?: { owner: string; what: Agreed; yesses: number }
      }
    | undefined
  /** `yesses`: how often their own wallet will ask, with this many pools to leave. */
  type Seen = { found: Found; stays: string[]; yesses: (leaves: number) => number }
  const forget = () => {
    for (const a of typed?.all ?? []) a.secret.fill(0)
    typed = undefined
    more.forget()
  }
  /** The yes their own wallet has to give, and whoever waits for it. */
  let pending:
    | {
        m: Making & { by: Theirs }
        make: () => Promise<Transaction>
        built?: { at: number; t: Promise<Transaction> }
        yes: (t: Transaction) => void
        no: (why: unknown) => void
      }
    | undefined
  /** The keys of links made since this page opened, by the payment's number. They go nowhere else. */
  const links = new Map<string, Uint8Array>()
  /** The last dry run. Its number is good for one payment, so approving it empties this. */
  let ready: { key: string; at: number; answer: Promise<Prepared> } | undefined
  const watchers = new Set<() => void>()
  const receivers = new Set<(m: Received, landed?: number) => void>()
  const followers = new Set<Parameters<Wallet['onComing']>[0]>()

  const set = (next: Partial<State>) => {
    const { wallets, people = [], prefs, looking } = stored.get()
    const wallet = 'wallet' in next ? next.wallet : state.wallet
    const network = wallet?.network ?? state.network
    state = { ...state, wallets, people, looking, prefs: prefsOf(prefs), network, ...next }
    for (const w of watchers) w()
  }
  const write = (next: Partial<Kept>) => stored.change((k) => ({ ...k, ...next }))
  const inUse = (k: Kept, w: Saved) => ({
    current: walletId(w),
    // The one they're leaving counts too: it may have been in use since before this was kept.
    last: {
      ...k.last,
      ...(state.wallet && { [state.wallet.network]: walletId(state.wallet) }),
      [w.network]: walletId(w),
    },
    away: undefined,
    used: Date.now(),
  })
  let locking = false
  /** Adds to what's known about the wallet being made. */
  const note = (more: Partial<NonNullable<Kept['making']>>) =>
    stored.change((k) => (k.making ? { ...k, making: { ...k.making, ...more } } : k))
  /**
   * Stellar's library is large, so it only loads when something needs it. `mine`: through the person's own server, if
   * they have one. Anything that decides how a payment ended, or changes the wallet, asks the public ones.
   */
  const chain = async (network: NetworkId, mine = false) => {
    const c = await import('../chain/index.ts')
    const own = mine && hasOwnServers(network)
    const place = own ? placeOf(network) : NETWORKS[network]
    const name = `${network} ${own ? place.rpc[0] : ''}`
    const stellar = lines.get(name) ?? c.connect(place)
    lines.set(name, stellar)
    return { ...c, stellar }
  }
  const lines = new Map<string, ReturnType<typeof import('../chain/index.ts').connect>>()
  /** The last answer, with the person's servers put to use. The same object while nothing changed. */
  let read: { from?: Partial<Prefs>; prefs: Prefs } = { prefs: withDefaults() }
  function prefsOf(from?: Partial<Prefs>): Prefs {
    if (read.from === from) return read.prefs
    read = { from, prefs: withDefaults(from) }
    for (const n of Object.keys(NETWORKS) as NetworkId[]) setServers(n, read.prefs.servers?.[n])
    return read.prefs
  }
  const judge: Judge = async (network, proof, until, quick) => {
    const c = await chain(network)
    return c.judge(c.stellar, proof, until, quick)
  }
  const goOn: GoOn = async (a) => {
    if (a.what.kind === 'out') {
      const { network, mid, what, job } = a
      if (!mid?.hash) return undefined
      const { isThere, landed } = await import('../across/circle.ts')
      const there = await isThere(network, mid.hash, what)
      if (there) return { type: 'ended', way: 'finish', there }
      if (!a.tried || job.proof.by !== 'mark') return undefined
      const one = await landed(network, mid.hash, job.proof.guard)
      if (!one) return undefined
      // Only Stellar says which record belongs to a number. Our server could name any.
      const e = await judge(network, job.proof, a.until)
      const right = e.type === 'happened' && e.hash === mid.hash
      return right
        ? { type: 'ended', way: 'finish', there: one.there, was: { ...what, ...one.was } }
        : undefined
    }
    const [o, { stellar }] = await Promise.all([import('../send/onward.ts'), chain(a.network)])
    return o.goOn(stellar, a)
  }
  const actions: Engine = engine({ server, judge, goOn, store: p.store })
  actions.watch(() => set({ actions: mine() }))
  const mine = () =>
    actions.list().filter((a) => a.owner === state.wallet?.owner && a.network === state.wallet.network)

  /** Two at once would each count on the same money standing behind a loan. What's signed for a second one is dropped. */
  const oneFirst = (what: What) => {
    if (what.kind === 'earn' && mine().some((a) => a.what.kind === 'earn' && isRunning(a)))
      throw new WouldFail({ code: 'one-first' })
  }

  /** What makes the keys and signs with them. Heavy, so the app fetches it once there's something to look at. */
  const signs = () => import('../keys/sign.ts')

  /** Reads the passkey, and hands its keys to `use`. They're wiped whatever happens. `here`: only for a `use` that signs. */
  async function withKeys<T>(
    id: string | undefined,
    must: string | undefined,
    use: (k: Keys, passkey: string) => Promise<T> | T,
    here?: AbortSignal,
  ): Promise<T> {
    const gone = () => {
      if (here?.aborted) throw new PasskeyError('cancelled')
    }
    gone()
    // Fetched before they're asked for their face or finger, so nobody is asked for nothing.
    await signs()
    const { id: passkey, secret } = await passkeys.read(id, here)
    // A browser closes its prompt when they leave the page. A phone leaves it there, and it can still be answered.
    if (here?.aborted) wipe(secret)
    gone()
    const made = await keysFrom(passkey, secret, must, use)
    // They left while it was being signed. What was made is dropped, and nothing has gone anywhere.
    gone()
    return made
  }
  async function keysFrom<T>(
    passkey: string,
    secret: Uint8Array,
    must: string | undefined,
    use: (k: Keys, passkey: string) => Promise<T> | T,
  ): Promise<T> {
    let k: Keys | undefined
    try {
      k = (await signs()).keysOf(secret)
      if (must && keyName(k) !== must) throw new PasskeyError('wrong-passkey')
      return await use(k, passkey)
    } finally {
      wipe(secret, ...(k ? [k.signing, k.sealing] : []))
    }
  }

  /** Says something about their page, signed. Nothing: our server has it. */
  async function inPublic(
    does: Said['does'],
    name: string,
    here?: AbortSignal,
  ): Promise<NameWhy | undefined> {
    const w = state.wallet as Saved
    if (!w.guard) throw new Error('It isn’t quantum-safe yet')
    const { markOf: printOf, speak } = await import('../social/say.ts')
    const chance = (n: number) =>
      [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('')
    const pass = chance(32)
    const at = Date.now()
    const { network, owner, guard } = w
    const said: Said = { network, guard, owner, does, name, pass: printOf(pass), at, once: chance(16) }
    const spoken = await withKeys(w.passkey, w.key, (k) => speak(said, k), here)
    const { why } = await server.people.say(network, spoken)
    if (why || does === 'off') return why
    await stored.change((k) => {
      const prefs = withDefaults(k.prefs)
      const passes = { ...prefs.passes, [inNetwork(network, owner)]: { pass, at } }
      return { ...k, prefs: { ...prefs, passes } }
    })
    set({})
    // Whom they followed before this counts from now on.
    for (const whom of state.prefs.follows ?? []) {
      const [on, person] = whom.split(' ')
      if (on === network && person)
        void server.people.follow(network, pass, person, true).catch(() => undefined)
    }
    return undefined
  }

  /** Everything on this device that a phone's messages can be about, with what they call it. */
  const marked = async () => {
    let k = await stored.read()
    if (!k.marks) {
      await stored.change((now) => ({ ...now, marks: now.marks ?? newMarks() }))
      k = await stored.read()
    }
    const { wallets, sites = {}, marks = '' } = k
    return wallets.flatMap(({ network, owner }) => [
      { network, owner, site: undefined, mark: markOf(marks, network, owner) },
      ...(sites[walletId({ network, owner })] ?? []).map((site) => ({
        ...{ network, owner, site, mark: markOf(marks, network, site) },
      })),
    ])
  }

  const show = async (w: Saved, made?: State['made']) => {
    await stored.change(({ making, looking, ...k }) => ({
      ...k,
      // It's switched now, so there's nothing left to only look at.
      ...(looking && walletId(looking) !== walletId(w) && { looking }),
      // Another window may be halfway with another address.
      ...(making && walletId(making) !== walletId(w) && { making }),
      // It keeps its place in the list. A new one goes last.
      wallets: k.wallets.some((x) => walletId(x) === walletId(w))
        ? k.wallets.map((x) => (walletId(x) === walletId(w) ? w : x))
        : [...k.wallets, w],
      ...inUse(k, w),
    }))
    set({ ...NOTHING_ON, phase: 'open', wallet: w, made, actions: [], adding: false })
    listen()
  }
  /** Our server hears it first, but someone may hand over goods for it. */
  const reallyCame = async (m: Received): Promise<{ m: Received; landed?: number }> => {
    const [{ cameAt }, { stellar }] = await Promise.all([import('../read/came.ts'), chain(m.network, true)])
    for (let i = 0; i < 4; i++) {
      if (i) await new Promise((next) => setTimeout(next, TIME.seen))
      const c = await cameAt(stellar, { ...m, to: m.owner }).catch(() => undefined)
      if (c) return { m: { ...m, units: String(c.units), from: c.from }, landed: c.landed }
    }
    return { m }
  }
  const lineTo = () => {
    line ??= liveLine(p.base, {
      message: (m) => {
        if (m.type === 'line' || m.type === 'price' || m.type === 'round') rooms.hear(m)
        else if (m.type === 'action') actions.heard(m.id, m.report)
        else if (m.type === 'across') for (const f of followers) f(m.network, m.owner, m.coming)
        else
          void reallyCame(m).then((r) => {
            for (const f of receivers) f(r.m, r.landed)
          })
      },
      open: (live) => set({ live }),
    })
    return line
  }
  const rooms = roomsWith((list) => {
    if (list.length || line) lineTo().rooms(list)
  })
  const listen = () => {
    const { wallet: w, wallets } = state
    if (!w) return
    // The others too: what they were doing carries on, and money may come. The one on screen first, as there's a limit.
    const others = wallets.filter((x) => walletId(x) !== walletId(w))
    lineTo().watch([w, ...others].map((x) => ({ network: x.network, address: x.owner })))
    void actions.resume().then(() => {
      set({ actions: mine() })
      void homeward()
    })
    more.load()
    atSites.load()
  }

  let turning = false
  /** When it was last tried, so a wallet that stays open doesn't ask Stellar all the time. */
  let turned = 0
  /** Links whose date has passed, in case our server didn't bring the money home. Whoever sends it, it only lands once. */
  const homeward = async () => {
    const due = actions.list().filter((a) => isDue(a))
    if (turning || !due.length || Date.now() - turned < HOMEWARD) return
    turning = true
    turned = Date.now()
    try {
      const { bringHome } = await import('../send/link.ts')
      for (const a of due) {
        const { stellar } = await chain(a.network)
        const how = await bringHome(stellar, a).catch(() => undefined)
        if (how) actions.saw(a.id, { type: 'emptied', how })
      }
    } finally {
      turning = false
    }
  }

  const more = devices({
    ...{ passkeys, server, set, stored, chain, withKeys, show },
    get: () => state,
    nameOf: (owner) => nameOf(owner),
    again: () => load(),
    closes: (w) => atSites.closes(w),
    leaving: (w) => atSites.leaving(w),
    async opening() {
      await actions.resume().catch(() => undefined)
      const stays = (w: What) => w.kind === 'earn' || w.kind === 'trade'
      return mine().some((a) => stays(a.what) && (isRunning(a) || needsLastLook(a)))
    },
  })

  const atSites = onSites({ server, nearby, set, stored, chain, withKeys, get: () => state })

  /** With the best way there is at this moment. */
  async function withWay<T extends Swap | Bet | Trade | Earn>(w: Saved, what: T): Promise<T> {
    if (what.kind === 'earn' ? !what.pays : what.kind !== 'swap' && !what.way) return what
    const [{ findRoute, goesThroughCoins }, { stellar }] = await Promise.all([
      import('../swap/index.ts'),
      chain(w.network),
    ])
    const { coin, amount } = (what.kind === 'earn' && what.pays) || what
    // A bet or a trade is in dollars, and lending in the pool's own coin, whatever they pay with. So the exchange is
    // asked what just that many cost.
    const wants =
      what.kind === 'earn'
        ? { get: what.coin.id, units: BigInt(what.amount) - BigInt(what.pays?.own ?? 0), exactly: true }
        : what.kind !== 'swap'
          ? {
              get: what.kind === 'bet' ? betsIn(w.network) : dollarIn(w.network, what.by),
              ...{ units: what.kind === 'bet' ? BigInt(what.puts) : dollarsFor(what), exactly: true },
            }
          : what.costs === undefined
            ? { get: what.into.id, units: BigInt(amount), exactly: false }
            : { get: what.into.id, units: BigInt(what.gets), exactly: true }
    const way = await findRoute(stellar, { give: coin.id, ...wants })
    // Our server carries nothing through somebody's own code, so that's said before they approve it.
    if (!way || !(await goesThroughCoins(stellar, way.route, wants.get)))
      throw new WouldFail({ code: 'no-route' })
    // More than they have, or than they said yes to. Tried out, that would only say the exchange refused.
    if (way.costs && BigInt(way.costs) > BigInt(amount)) throw new WouldFail({ code: 'price-moved' })
    if (what.kind === 'swap') return { ...what, ...way }
    const { route, costs = amount } = way
    if (what.kind === 'earn') return { ...what, ...(what.pays && { pays: { ...what.pays, route, costs } }) }
    return { ...what, way: { route, costs, moves: what.way?.moves ?? 0 } }
  }

  /** One yes for two things: the coin is added, and once Stellar has it, `ready` tries out what it was for and it goes. */
  async function withItsCoin(
    coin: { id: string },
    page: AbortSignal | undefined,
    ready: (w: Saved, stellar: Stellar) => Promise<Prepared>,
  ): Promise<string | undefined> {
    const w = state.wallet as Saved
    let made: string | undefined
    await more.change({ kind: 'coin', coin: coin.id }, page, async (k) => {
      const [{ approve }, { stellar, block }] = await Promise.all([
        import('../send/index.ts'),
        chain(w.network, true),
      ])
      const p = await ready(w, stellar)
      const [newest, tree] = await Promise.all([block(stellar).catch(() => p.block), p.fresh?.()])
      const job = approve(stellar, tree ? { ...p, tree } : p, w.guard, k, Math.max(p.block, newest))
      await actions.start(begin({ network: w.network, owner: w.owner, what: p.what, job }, Date.now()))
      made = job.id
    })
    const { wallet: on, change } = state
    if (made && change?.step === 'done' && on?.owner === w.owner && on.network === w.network)
      await more.seen()
    return made
  }

  /** `number`: another try of a payment that already has one. "already" means that one has paid. */
  async function dryRun(w: Saved, what: What, number?: Prepared['number']): Promise<Prepared | 'already'> {
    const [{ prepareSend }, c] = await Promise.all([import('../send/index.ts'), chain(w.network, true)])
    try {
      return await prepareSend(c.stellar, { guard: w.guard, owner: w.owner, what, ...(number && { number }) })
    } catch (e) {
      if (e instanceof c.Unexpected) throw new WouldFail({ code: 'unexpected', detail: e.message })
      if (e instanceof c.WeStop) throw new WouldFail({ code: e.code })
      if (!(e instanceof c.Refused)) throw e
      const other =
        what.kind === 'swap' ? what.into : what.kind === 'earn' ? (what.down ?? what.pays)?.coin : undefined
      const ids = what.kind === 'give' ? [] : [what.coin.id, ...(other ? [other.id] : [])]
      const coins = ids.map((id) => c.coinContract(id, c.stellar.network.passphrase))
      const goes = {
        swap: 'exchange',
        earn: what.kind !== 'earn' ? undefined : what.vault ? 'vault' : what.pays ? 'exchange' : 'pool',
        send: undefined,
        give: undefined,
        out: undefined,
        bet: what.kind === 'bet' && what.way ? 'exchange' : undefined,
        trade: what.kind === 'trade' && what.way ? 'exchange' : undefined,
      } as const
      const by = goes[what.kind] ?? (needsHelper(what) ? 'helper' : undefined)
      const pocket =
        what.kind === 'trade' && what.by === 'blend'
          ? (await import('../trade/blend.ts')).pocketOf(c.stellar.network, w)
          : undefined
      const why = c.whyRefused(e, w.guard, coins, by, pocket)
      if (why === 'already') return why
      throw new WouldFail(why)
    }
  }

  /** A wallet on a phone said yes: to look at its address, or to go on with one that's being switched. */
  const there = phones({
    ...{ server, set, stored, note, get: () => state },
    async came(network, owner, by) {
      const { making } = stored.get()
      if (making?.by && state.phase === 'stopped') {
        if (making.owner !== owner || making.network !== network) return false
        await stored.change((k) => ({
          ...k,
          ...(k.making && { making: { ...k.making, by } }),
          ...(k.looking?.owner === owner && { looking: { ...k.looking, by } }),
        }))
        set({ by, stopped: { code: 'not-allowed', detail: 'connected' } })
        return true
      }
      await lookAt({ network, owner, by, at: Date.now() })
      return true
    },
  })

  /** The name it has, or the next one. */
  const nameOf = (owner: string) => {
    const { wallets } = stored.get()
    const had = wallets.find((w) => w.owner === owner)?.name
    if (had) return had
    for (let n = wallets.length + 1; ; n++) {
      const name = say(msg`Account ${{ n }}`)
      if (!wallets.some((w) => w.name === name)) return name
    }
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

  /**
   * An old key that stays in its own wallet. Each thing it has to sign waits here, with its reason on screen, until they
   * press to open that wallet. Refusing there changes nothing: the same thing can be asked again.
   */
  const theirKey = (m: Making & { by: Theirs }, said = { n: 0 }): OldKey => ({
    address: m.owner,
    theirs: true,
    sign: (build, why: Asked) =>
      new Promise((yes, no) => {
        const built = { at: Date.now(), t: build() }
        pending = { m, make: build, built, yes, no }
        said.n++
        const asks = { by: m.by, why, ...turnOf(why, said.n, m.yesses) }
        // What can't be built isn't theirs to answer. The one who asked decides what to do about it.
        built.t.then(
          () => pending?.built === built && set({ asks }),
          (e) => {
            if (pending?.built !== built) return
            pending = undefined
            no(e)
          },
        )
      }),
  })
  const dropAsking = (why: unknown) => {
    const { no } = pending ?? {}
    pending = undefined
    set({ asks: undefined })
    no?.(why)
  }

  /** Runs to the end, or stops somewhere safe. Without keys, it follows what our server is doing on their phone. */
  async function make(keys?: Keys) {
    const m = stored.get().making
    if (!m) return
    const brings = m.brought && m.owner
    const first = brings ? 'cleaning' : 'opening'
    set({
      ...{ phase: 'making', step: m.step ?? first, since: Date.now(), brings, by: m.by, asks: undefined },
      ...{ stopped: undefined, waits: undefined, makes: m.owner },
    })
    await note({ waits: undefined })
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
      const keep = async ({ ends }: Making) => {
        await note({ ends })
        set({ ends })
      }
      const work = { stellar, server, making: m, step: reach, keep }
      const { still } = m.by?.phone
        ? await there.make(stellar, m, keys, { step: reach, keep })
        : await finish({ ...work, keys: keys as Keys, ...(m.by && { theirs: theirKey({ ...m, by: m.by }) }) })
      if (!(await protectedNow(stellar, m.owner, m.guard))) throw new Error('Not protected yet')
      const { network, owner, guard, passkey, key } = m
      await show(
        { network, owner, guard, name: nameOf(owner), passkey, key, ...(m.brought && { brought: true }) },
        { brought: !!m.brought, ...(still && { still }) },
      )
    } catch (e) {
      const { Unfinished } = await import('../make/index.ts')
      const why = e instanceof Unfinished ? e.reason : undefined
      // Remembered, so the address is there again next time without asking for the passkey first.
      const waits = !brings && !!why && wantsMoney(why)
      await note({ ...(waits && { waits: why }), there: undefined })
      set({ phase: 'stopped', stopped: why, waits: waits ? m.owner : undefined, asks: undefined })
    }
  }

  /** The wallet of this window, where that isn't the one they chose. */
  let once: string | undefined
  /** What this device kept, and where that leaves us. */
  async function load() {
    const kept = await stored.read()
    const current = once ?? kept.current ?? ''
    const wallet =
      kept.wallets.find((w) => walletId(w) === current) ??
      // As it was written before there could be several.
      kept.wallets.find((w) => w.owner === current) ??
      kept.wallets[0]
    const idle = Date.now() - kept.used > withDefaults(kept.prefs).lock
    const { making, looking } = kept
    // Nobody has to unlock what anyone can look at.
    const looks = !making && looking && (!wallet || current === walletId(looking)) ? looking : undefined
    if (looks) return showLooking(looks)
    const { away } = kept
    if (away && wallet && !idle && !making && !kept.wallets.some((w) => w.network === away)) {
      set({ wallet })
      listen()
      return visit(away, wallet)
    }
    set({
      ...NOTHING_ON,
      phase: making ? 'stopped' : wallet ? (idle ? 'locked' : 'open') : 'none',
      wallet,
      step: making?.step,
      ends: making?.ends,
      brings: making?.brought && making.owner,
      makes: making?.owner,
      by: making?.by,
      stopped: making?.waits,
      waits: making?.waits && making.owner,
      adding: false,
      network: wallet?.network ?? withDefaults(kept.prefs).network ?? FIRST_NETWORK,
    })
    listen()
    // Our server went on with it while this page was closed.
    if (making?.there === 'switch') void alone(() => make())
    if (making?.there === 'undo') void alone(() => undoThere(making)).catch(() => undefined)
  }
  /** Back in front of them. Another window may have changed a setting, locked it or removed this wallet. */
  async function comeBack() {
    if (state.phase === 'visiting' && (await stored.read()).used === 0) return load()
    if (state.phase !== 'open') return
    const { wallets, used } = await stored.read()
    const w = state.wallet
    const now = w && wallets.find((x) => walletId(x) === walletId(w))
    if (used === 0 || !now) await load()
    else {
      set({ wallet: now })
      // A change that another window began is followed here too.
      more.load()
      atSites.load()
      await actions.resume()
      void homeward()
    }
  }

  const dropMaking = () => stored.change(({ making: _, ...rest }) => rest)
  /** The first page, for another passkey. With a way back if there's a wallet. */
  const first = (network = state.network) =>
    set({
      ...{ ...NOTHING_ON, phase: 'none', wallet: undefined, actions: [], network },
      adding: stored.get().wallets.length > 0 || !!stored.get().looking,
    })
  const visit = (network: NetworkId, { owner, name }: Pick<Saved, 'owner' | 'name'>) =>
    set({
      ...{ ...NOTHING_ON, phase: 'visiting', wallet: undefined, actions: [], adding: false, network },
      visits: { network, owner, name },
    })
  /** It's as it was, and still theirs to look at. */
  async function undone({ by, owner, network }: Making) {
    await dropMaking()
    const { looking } = stored.get()
    if (by && looking?.owner === owner) showLooking(looking)
    else first(network)
  }
  async function undoThere(m: NonNullable<Kept['making']>) {
    const { stellar } = await chain(m.network)
    try {
      const how = await there.undo(stellar, m)
      set({ asks: undefined, ends: stored.get().making?.ends })
      if (how === 'undone') await undone(m)
      return how
    } catch (e) {
      // Only a connection that ended needs something else than pressing it again.
      const { reason } = e as { reason?: Reason }
      const gone = reason?.detail === 'disconnected' && { stopped: reason }
      set({ asks: undefined, ends: stored.get().making?.ends, ...gone })
      throw e
    }
  }
  const lookAt = async (looking: Looking) => {
    forget()
    await write({ looking, current: walletId(looking) })
    showLooking(looking)
  }
  /** The address they connected, on screen. What it holds is read by the page. */
  const showLooking = (l: Looking) =>
    set({
      ...{ ...NOTHING_ON, phase: 'looking', wallet: undefined, actions: [], adding: false },
      network: l.network,
    })

  const { phoneApps, connectPhone, leavePhone } = there
  const { load: _, leaving: __, closes: ___, ...toSites } = atSites
  return {
    ...{ ...more, ...toSites, phoneApps, connectPhone, leavePhone },
    get: () => state,
    watch(changed) {
      watchers.add(changed)
      return () => watchers.delete(changed)
    },
    onReceived(f) {
      receivers.add(f)
      return () => receivers.delete(f)
    },
    onComing(f) {
      followers.add(f)
      return () => followers.delete(f)
    },

    rooms,

    async start() {
      if (state.phase !== 'starting') return
      await load()
      const held = await globalThis.navigator?.locks?.query()
      const { making } = stored.get()
      if (making && !making.there && held?.held?.some((l) => l.name === MAKING)) void elsewhere()
      const page = globalThis.document
      page?.addEventListener('visibilitychange', () => !page.hidden && void comeBack().catch(() => undefined))
      setInterval(() => {
        const unused = Date.now() - stored.get().used > state.prefs.lock
        if (state.phase === 'open' && unused && !state.actions.some(isRunning)) set({ phase: 'locked' })
        if (state.phase === 'visiting' && unused) void load()
        // A link's date can come while this stays open.
        if (globalThis.document?.hidden !== true) void homeward()
      }, 15_000)
    },

    async create(network) {
      const brings = typed?.network === network ? typed.yes?.owner : undefined
      await signs()
      // Someone with several addresses has to be able to tell their passkeys apart.
      const { id, secret } = await passkeys.create(brings ? `Stillmine …${brings.slice(-4)}` : 'Stillmine')
      const key = await keysFrom(id, secret, undefined, keyName)
      fresh = { network, passkey: id, key }
      set({ phase: 'checking-key', brings, by: brings ? typed?.by : undefined })
    },

    theirWallets: async () => (await outside?.list()) ?? [],

    async connect(network, by) {
      if (!outside) throw new TheirsError('gone')
      const owner = await outside.connect(by.id, network)
      await lookAt({ network, owner, by: { id: by.id, name: by.name }, at: Date.now() })
    },
    async disconnect() {
      const { looking } = stored.get()
      if (looking?.by.phone) void there.end(looking)
      forget()
      await stored.change(({ looking: _, ...k }) => k)
      await load()
    },
    async lookAgain() {
      const { looking } = stored.get()
      if (!looking || state.phase === 'locked') return
      drop()
      await write({ current: walletId(looking) })
      showLooking(looking)
    },
    async answer(again) {
      const { making } = stored.get()
      if (state.asks?.by.phone && making) return void there.again(making)
      const [p, { asks }] = [pending, state]
      if (!p || !asks || (asks.open && !again) || !outside) return
      set({ asks: { ...asks, open: true, trouble: undefined } })
      const { network, owner, by } = p.m
      try {
        // They may have gone for coffee since it was built.
        if (!p.built || Date.now() - p.built.at > THEIRS.fresh) p.built = { at: Date.now(), t: p.make() }
        const t = await p.built.t.catch((e) => {
          throw new NotBuilt(e)
        })
        const { signedByThem, NotTheSame } = await import('../chain/index.ts')
        const back = await outside.sign(by.id, t.toXdr(), { network, address: owner })
        if (pending !== p) return
        let signed: Transaction
        try {
          signed = signedByThem(t, back, owner)
        } catch (e) {
          throw e instanceof NotTheSame ? new TheirsError('changed', e.message) : e
        }
        pending = undefined
        set({ asks: undefined })
        p.yes(signed)
      } catch (e) {
        if (pending !== p) return
        if (e instanceof NotBuilt) return dropAsking(e.why)
        p.built = undefined
        set({ asks: { ...asks, open: false, trouble: e instanceof TheirsError ? e.trouble : 'silent' } })
      }
    },
    stopAsking() {
      const { making } = stored.get()
      if (state.asks?.by.phone && making) return void there.stop(making)
      void import('../make/index.ts').then(({ Unfinished }) =>
        dropAsking(new Unfinished({ code: 'not-allowed', detail: 'stopped' })),
      )
    },

    async bring(network, what) {
      forget()
      const { openedBy } = await import('../bring/index.ts')
      const all = await openedBy(NETWORKS[network], what)
      typed = { network, all }
      return all.map(({ secret: _, ...a }) => a)
    },

    async look(owner) {
      const { looking } = stored.get()
      if (state.phase === 'looking' && looking && !typed)
        typed = { network: looking.network, all: [], by: looking.by }
      const network = typed?.network
      if (!network) throw new Error('Nothing was typed')
      const [{ look, permissionId, yesses }, { stellar }, known] = await Promise.all([
        import('../bring/index.ts'),
        chain(network),
        server.permissions(network, owner),
      ])
      const found = await look(stellar, owner, { known })
      const stays = found.permissions.filter((p) => p.stays && p.stays !== 'stranger').map(permissionId)
      if (typed) typed = { ...typed, seen: { found, stays, yesses: (n) => yesses(found, n) } }
      return found
    },

    agree(owner, { dollars, leave }) {
      const seen = typed?.seen
      if (!typed || seen?.found.owner !== owner) throw new Error('Nobody has looked at this address')
      const add = dollars && seen.found.dollars === 'fits' ? [USDC[typed.network]] : []
      const coins = [...seen.found.coins.map((c) => c.id), ...add]
      const what = { coins, leave, stays: seen.stays }
      typed = { ...typed, yes: { owner, what, yesses: seen.yesses(leave.length) } }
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
        const by = typed?.by
        const secret = yes && typed?.all.find((a) => a.address === yes.owner)?.secret
        if (state.brings && !secret && !by) throw new Error('What was typed is gone')
        const from = yes && (by ? { by, owner: yes.owner, yesses: yes.yesses } : secret && { secret })
        const making = start(stellar, keys, Date.now(), yes && from ? { ...from, ...yes.what } : undefined)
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

    async deposit() {
      const m = stored.get().making
      if (!m) return undefined
      const [{ deposited }, { stellar }] = await Promise.all([import('../make/index.ts'), chain(m.network)])
      return deposited(stellar, m.owner)
    },

    async startOver() {
      const { making } = stored.get()
      const theirs = !!(making?.by ?? typed?.by)
      drop()
      await alone(async () => {
        if (making?.by?.phone) void there.stop(making)
        await dropMaking()
        // Their own wallet still opens it, so it's still there to look at.
        const { looking } = stored.get()
        if (theirs && looking) showLooking(looking)
        else first()
      })
    },

    async undo() {
      const m = stored.get().making
      if (!m) return 'undone'
      const [{ undo }, { stellar }] = await Promise.all([import('../make/index.ts'), chain(m.network)])
      const { by } = m
      if (by?.phone) return alone(() => undoThere(stored.get().making ?? m))
      return withKeys(m.passkey, m.key, (keys) =>
        alone(async () => {
          const theirs = by && { theirs: theirKey({ ...m, by, yesses: 0 }) }
          const how = await undo({ stellar, keys, making: stored.get().making ?? m, ...theirs })
          if (how === 'undone') await undone(m)
          return how
        }),
      )
    },

    async open(network) {
      return withKeys(undefined, undefined, async (keys, passkey) => {
        const [{ find, halfMade }, { stellar }] = await Promise.all([
          import('../make/index.ts'),
          chain(network),
        ])
        const found = await find(stellar, keys)
        const key = keyName(keys)
        if (!found?.done) {
          const making = await halfMade(stellar, keys)
          if (!making) return found ? 'unfinished' : 'none'
          await alone(async () => {
            await write({ making: { ...making, passkey, key } })
            await make(keys)
          })
          return 'open'
        }
        const { owner, guard, alone: single } = found
        const before = stored.get().wallets.find((w) => w.owner === owner && w.network === network)
        await show({
          ...(before ?? (!single && { words: 'unknown' as const })),
          ...{ network, owner, guard, name: nameOf(owner), passkey, key },
        })
        return 'open'
      })
    },

    async unlock() {
      const w = state.wallet
      if (!w) return
      await withKeys(w.passkey, w.key, () => undefined)
      await write({ used: Date.now(), away: undefined })
      set({ phase: 'open' })
    },

    async lock() {
      // Saved first: a window closed the moment it said "Locked" would have opened again without asking.
      locking = true
      try {
        await write({ used: 0 })
      } finally {
        locking = false
        // Whoever is visiting has it somewhere else.
        if (state.wallet) set({ phase: 'locked' })
        else await load()
      }
    },

    used() {
      const isIn = state.phase === 'open' || state.phase === 'visiting'
      if (isIn && !locking && Date.now() - stored.get().used > 30_000) void write({ used: Date.now() })
    },

    async pick(which, how) {
      // Another window may have locked it since.
      const isOut = state.phase === 'looking' || state.phase === 'visiting'
      if (isOut) await stored.read()
      const w = stored.get().wallets.find((x) => walletId(x) === walletId(which))
      if (!w || state.phase === 'locked') return
      ready = undefined
      drop()
      once = how?.once ? walletId(w) : undefined
      // Looking needs no unlocking, so it must not be a way around it.
      if (isOut && Date.now() - stored.get().used > state.prefs.lock) {
        if (!once) await write({ current: walletId(w) })
        return load()
      }
      await stored.change((k) => ({ ...k, ...(once ? { used: Date.now() } : inUse(k, w)) }))
      set({ ...NOTHING_ON, phase: 'open', wallet: w, actions: [], adding: false })
      listen()
    },
    async turn(to) {
      const { wallets, last } = stored.get()
      const there = wallets.filter((w) => w.network === to)
      const w =
        there.find((x) => walletId(x) === last?.[to]) ??
        there.find((x) => x.owner === state.wallet?.owner) ??
        there[0]
      const from = state.wallet
      if (w) await this.pick(w)
      else if (state.phase === 'open' && from) {
        await write({ away: to })
        visit(to, from)
      } else if (state.phase !== 'locked') first(to)
    },
    add: (network) => first(network),
    async back() {
      drop()
      await load()
    },
    async rename(name) {
      const w = state.wallet as Saved
      const said = name.trim().slice(0, 40)
      if (!said) return
      await stored.change((k) => ({
        ...k,
        wallets: k.wallets.map((x) => (walletId(x) === walletId(w) ? { ...x, name: said } : x)),
      }))
      set({ wallet: { ...w, name: said } })
    },
    showPage: (name, here) => inPublic('page', name, here),
    async hidePage(here) {
      const w = state.wallet as Saved
      const id = inNetwork(w.network, w.owner)
      const pass = state.prefs.passes?.[id]?.pass
      if (!pass || !(await server.people.off(w.network, pass))) await inPublic('off', '', here)
      await stored.change((k) => {
        const { [id]: _, ...passes } = k.prefs?.passes ?? {}
        return { ...k, prefs: { ...withDefaults(k.prefs), passes } }
      })
      set({})
    },
    async follow(person) {
      const w = state.wallet as Saved
      const whom = inNetwork(w.network, person)
      await stored.change((k) => {
        const prefs = withDefaults(k.prefs)
        return { ...k, prefs: { ...prefs, follows: followed(prefs, whom) } }
      })
      set({})
      const pass = state.prefs.passes?.[inNetwork(w.network, w.owner)]?.pass
      // They follow whether our server counts it or not.
      if (pass)
        await server.people
          .follow(w.network, pass, person, !!state.prefs.follows?.includes(whom))
          .catch(() => undefined)
    },
    async hears() {
      const all = await marked()
      const prefs = withDefaults((await stored.read()).prefs)
      const kinds = ['money', 'loan', 'round', 'trade'] as const
      const only = kinds.filter((what) => wants(prefs, what))
      const plain = ({ network, owner, site, mark }: (typeof all)[number]) => ({
        ...{ network, id: site ?? owner, mark },
      })
      return {
        addresses: only.length
          ? all
              .filter((x) => !x.site)
              .map((x) => ({ ...plain(x), ...(only.length < kinds.length && { only }) }))
          : [],
        sites: wants(prefs, 'site') ? all.filter((x) => x.site).map(plain) : [],
      }
    },
    async heard(mark) {
      const it = (await marked()).find((x) => x.mark === mark)
      return it && { network: it.network, owner: it.owner, ...(it.site && { site: it.site }) }
    },
    async prefer(change) {
      await stored.change((k) => {
        const now = withDefaults(k.prefs)
        return { ...k, prefs: { ...now, ...(typeof change === 'function' ? change(now) : change) } }
      })
      set({})
    },
    async savePerson(p) {
      const other = (x: Person) => x.network !== p.network || x.address !== p.address
      await stored.change((k) => ({
        ...k,
        people: [...(k.people ?? []).filter(other), p].sort((a, b) => a.name.localeCompare(b.name)),
      }))
      set({})
    },
    async forgetPerson(p) {
      await stored.change((k) => ({
        ...k,
        people: (k.people ?? []).filter((x) => x.network !== p.network || x.address !== p.address),
      }))
      set({})
    },

    async route(p, signal) {
      const w = state.wallet as Saved
      const [{ findRoute }, { stellar }] = await Promise.all([import('../swap/index.ts'), chain(w.network)])
      return findRoute(stellar, p, signal)
    },
    async elsewhere(p, signal) {
      const w = state.wallet as Saved
      return (await import('../swap/index.ts')).onStellar(placeOf(w.network), p, signal)
    },

    async poolPrices(oracle) {
      const { network } = state.wallet as Saved
      const [e, { stellar }] = await Promise.all([import('../earn/index.ts'), chain(network, true)])
      return e.poolPrices(stellar, oracle, e.poolCoins(network))
    },
    async rewards(ids) {
      const w = state.wallet as Saved
      const [e, { stellar }] = await Promise.all([import('../earn/index.ts'), chain(w.network, true)])
      return e.rewards(stellar, w.guard, ids)
    },

    async prepare(what, of) {
      const w = state.wallet as Saved
      if (isPriced(what)) {
        const [now] = await Promise.all([
          what.kind === 'out' ? what : withWay(w, what),
          // Another window may have tried it again, or stopped one of its own.
          actions.resume().catch(() => undefined),
        ])
        oneFirst(what)
        const { numberIn } = await import('../send/index.ts')
        const stopped = openLike(mine(), what.kind, of)
        const p = await dryRun(w, now, stopped && numberIn(stopped.job.proof)).catch((e) => {
          // So old that the guard would take nothing with that number anymore. Then there's nothing it could do twice.
          if (stopped && e instanceof WouldFail && e.reason.code === 'too-old') return dryRun(w, now)
          throw e
        })
        if (p !== 'already') return p
        // A new number can't have been used.
        if (!stopped) throw new WouldFail({ code: 'other', detail: 'A new number was already used' })
        actions.saw(stopped.id, { type: 'already' })
        throw new Happened(stopped.id)
      }
      const key = JSON.stringify([w.network, w.owner, what])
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

    catchUp: () => actions.resume().catch(() => undefined),

    async pay(prepared, here) {
      const w = state.wallet as Saved
      const [{ approve, approveHelped }, { stellar, block }] = await Promise.all([
        import('../send/index.ts'),
        chain(w.network, true),
      ])
      // Asked for while the person looks at the prompt, so it costs no time.
      const newest = block(stellar).catch(() => prepared.block)
      const sign = async (k: Keys) => {
        // Some markets take no price older than a minute, and saying yes takes its time.
        const [last, tree] = await Promise.all([newest, prepared.fresh?.()])
        const now = Math.max(prepared.block, last)
        if (!needsHelper(prepared.what))
          return approve(stellar, tree ? { ...prepared, tree } : prepared, w.guard, k, now)
        const job = approveHelped(stellar, prepared, w, k, now)
        if (job.link) links.set(job.id, helperSeed(k.sealing, job.id))
        return job
      }
      const job = await withKeys(w.passkey, w.key, sign, here)
      ready = undefined
      const what = sentTo(prepared.what, job)
      if (isPriced(what)) await actions.resume().catch(() => undefined)
      const before = mine().find((a) => a.id === job.id)
      // It went through, or is on its way again, while their passkey was asking. What was signed just now is dropped.
      if (before && before.state !== 'failed') throw new Happened(job.id)
      oneFirst(what)
      await actions.start(
        before
          ? again({ ...before, what }, job, Date.now())
          : begin({ network: w.network, owner: w.owner, what, job }, Date.now()),
      )
      return job.id
    },

    swapInto: (what, page) =>
      withItsCoin(what.into, page, async (w, stellar) => {
        const [{ swapTree }, tried] = await Promise.all([
          import('../swap/index.ts'),
          onceItsThere(async () => dryRun(w, await withWay(w, what))),
        ])
        const now = tried !== 'already' && tried.what.kind === 'swap' ? tried.what : undefined
        // They said yes to this much. For less, only they can say it again.
        if (!now || tried === 'already' || BigInt(now.gets) < BigInt(what.least))
          throw new WouldFail({ code: 'price-moved' })
        const its =
          what.costs !== undefined
            ? { ...now, amount: what.amount }
            : BigInt(now.least) < BigInt(what.least)
              ? { ...now, least: what.least }
              : now
        return {
          ...tried,
          what: its,
          tree: swapTree(stellar.network, { guard: w.guard, what: its }, tried.number),
        }
      }),

    earnInto: (what, page) =>
      withItsCoin(what.coin, page, async (w) => {
        // Its rules for a loan are asked again here, at the prices of this moment.
        const tried = await onceItsThere(async () => dryRun(w, await withWay(w, what)))
        if (
          tried === 'already' ||
          BigInt(tried.what.kind === 'earn' ? tried.what.amount : 0) < BigInt(what.amount)
        )
          throw new WouldFail({ code: 'other', detail: 'The pool gives less than what was read' })
        return tried
      }),

    betInto: (what, page) =>
      withItsCoin({ id: betsIn((state.wallet as Saved).network) }, page, async (w) => {
        const tried = await onceItsThere(async () => dryRun(w, await withWay(w, what)))
        // They said yes to this much. If the same bet costs more by now, only they can say it again.
        if (tried === 'already' || tried.what.kind !== 'bet') throw new WouldFail({ code: 'other' })
        return tried
      }),

    tradeInto: (what, page) =>
      withItsCoin({ id: dollarIn((state.wallet as Saved).network, what.by) }, page, async (w) => {
        const tried = await onceItsThere(async () => dryRun(w, await withWay(w, what)))
        if (tried === 'already' || tried.what.kind !== 'trade') throw new WouldFail({ code: 'other' })
        return tried
      }),

    async retry(a, here) {
      const w = state.wallet as Saved
      const [{ approve, approveHelped, numberIn }, { stellar }] = await Promise.all([
        import('../send/index.ts'),
        chain(w.network),
      ])
      const ready = await dryRun(w, fromNow(a), numberIn(a.job.proof))
      if (ready === 'already') return actions.saw(a.id, { type: 'already' })
      const sign = (k: Keys) => {
        if (!needsHelper(a.what)) return approve(stellar, ready, w.guard, k, ready.block)
        const job = approveHelped(stellar, ready, w, k, ready.block)
        if (job.link) links.set(job.id, helperSeed(k.sealing, job.id))
        return job
      }
      const job = await withKeys(w.passkey, w.key, sign, here)
      await actions.start(again({ ...a, what: sentTo(ready.what, job) }, job, Date.now()))
    },

    async choose(a, way) {
      const o = a.job.onward
      if (!a.byHand || !o) return actions.choose(a.id, way)
      const w = state.wallet as Saved
      const [{ byHand }, { stellar }] = await Promise.all([import('../send/onward.ts'), chain(w.network)])
      const end = await withKeys(w.passkey, w.key, (k) =>
        byHand(stellar, a.owner, { ...o, number: a.id }, k, way),
      )
      if (end) actions.saw(a.id, end)
    },

    async fetchBack(s, here) {
      const w = state.wallet as Saved
      const [{ byHand }, { helperKey }, { stellar }] = await Promise.all([
        import('../send/onward.ts'),
        import('../send/index.ts'),
        chain(w.network),
      ])
      const back = async (k: Keys) => {
        if (helperKey(k, s.number).publicKey() !== s.helper) return false
        await byHand(stellar, w.owner, s, k, 'back')
        return true
      }
      return withKeys(w.passkey, w.key, back, here)
    },

    linkKey: (number) => links.get(number),

    async makeLink({ address, number }, here) {
      const w = state.wallet as Saved
      const { helperKey } = await import('../send/index.ts')
      const made = await withKeys(
        w.passkey,
        w.key,
        (k) => helperKey(k, number).publicKey() === address && helperSeed(k.sealing, number),
        here,
      )
      if (!made) return undefined
      links.set(number, made)
      return made
    },

    async takeBack(s, here) {
      const w = state.wallet as Saved
      const [link, { helperKey }, { stellar }] = await Promise.all([
        import('../send/link.ts'),
        import('../send/index.ts'),
        chain(w.network),
      ])
      const look = await withKeys(
        w.passkey,
        w.key,
        (k) =>
          helperKey(k, s.number).publicKey() === s.address
            ? link.takeBack(stellar, { ...s, owner: w.owner }, k)
            : undefined,
        here,
      )
      if (!look) return 'elsewhere'
      const end = await look()
      if (end !== 'still-there')
        actions.saw(s.number, { type: 'emptied', how: end === 'home' ? 'back' : end })
      return end
    },

    async behind(take, signal) {
      const [{ lookAt }, { stellar }] = await Promise.all([import('../send/link.ts'), chain(take.network)])
      return lookAt(stellar, take, signal)
    },

    async take(from, held) {
      const w = state.wallet as Saved
      if (from.network !== w.network) throw new Error('For the other network')
      const [{ take }, { stellar }] = await Promise.all([import('../send/link.ts'), chain(w.network)])
      return take(stellar, from, held, w.owner)
    },
  }
}
/** Whoever tries it out can be a block or two behind the coin that was just added. */
async function onceItsThere<T>(ask: () => Promise<T>): Promise<T> {
  for (let left = 4; ; left--) {
    try {
      return await ask()
    } catch (e) {
      if (!left || !(e instanceof WouldFail) || e.reason.code !== 'not-accepted') throw e
      await new Promise((next) => setTimeout(next, TIME.block))
    }
  }
}
/** The dollars every round is in. */
const betsIn = (network: NetworkId) => ROUNDS[network]?.coin ?? USDC[network]
/** Another try of a link goes back as many days from now as they chose. */
const fromNow = ({ what, at }: Action): What => {
  const link = what.kind === 'send' && what.link
  const days = link ? Math.round((link - minuteOf(at)) / 1_440) : 0
  return days ? { ...(what as Send), link: minuteIn(days, Date.now()) } : what
}
/** Its one-time address is only known once the passkey has made it. */
const sentTo = (what: What, { link }: Job): What =>
  link && what.kind === 'send' ? { ...what, to: link.helper } : what
