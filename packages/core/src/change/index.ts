/**
 * Changing a locked wallet: a device in or out, new words, a new coin, new permissions, or leaving.
 *
 * Its old key is off for good, so a change goes through a door agreed to earlier, and has to leave a new door behind.
 * Everything is signed before that door opens. The next door goes into the guard first, and only once Stellar shows it
 * there does our server get the rest: from then on this device isn't needed, and nobody can close the account behind a
 * door that isn't there. If our server is gone, or says a lot and does nothing, this device does the same steps alone.
 * Then the open account pays for storing the next door, so the guard is only asked beforehand whether it will take it.
 * If both are gone, any other key of the wallet can.
 */

import { pbkdf2 } from '@noble/hashes/pbkdf2.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { concatBytes } from '@noble/hashes/utils.js'
import { type Keypair, StrKey, Transaction, xdr } from '@stellar/stellar-sdk'
import { collectionsOf, outsiders, permissionId, takeBack } from '../bring/look.ts'
import {
  type AccountState,
  accepts,
  allowsAll,
  appKey,
  approval,
  asset,
  asWeighed,
  carry,
  closing,
  coinContract,
  contractKey,
  type During,
  does,
  dryRun,
  type Fair,
  fair,
  findWay,
  forgets,
  type Grant,
  type GuardState,
  guardCalls,
  handOver,
  LIMITS,
  leaseEnd,
  letsIn,
  liveSafe,
  madeAt,
  makeSafe,
  mayGive,
  type NewKey,
  nextSecret,
  openings,
  openSafe,
  permits,
  readAccount,
  readGuard,
  readPermissions,
  readReaders,
  readSafe,
  renewals,
  room,
  type Safe,
  type Stellar,
  safeValue,
  sealTo,
  send,
  signedFor,
  sleeps,
  strongKeys,
  type Tree,
  toJob,
  type Way,
  type Ways,
  withQuantumKey,
} from '../chain/index.ts'
import { address, hex } from '../chain/value.ts'
import { BLOCKS, DEAREST, MOST_COINS, type NetworkId, PAPERS, TIME } from '../config/index.ts'
import { hasAny } from '../earn/check.ts'
import { readLent } from '../earn/vaults.ts'
import { type Job, TOO_DEAR } from '../flow/action.ts'
import type { Report } from '../flow/engine.ts'
import { type Keys, nameOf, nameOfPublic } from '../keys/derive.ts'
import { sign, verify } from '../keys/sign.ts'
import { Unfinished } from '../make/index.ts'
import { toUnits } from '../money.ts'
import { readAccount as readCoins } from '../read/index.ts'
import { pocketOn } from '../read/pocket.ts'
import type { ChangePapers, OurServer } from '../server/index.ts'
import { hasTrades } from '../trade/query.ts'
import { readTrades } from '../trade/read.ts'
import { type End, lacks, next, type Paper, type Parts } from './steps.ts'

export interface Locked {
  network: NetworkId
  owner: string
  guard: string
}

export type Want =
  /**
   * Every permission again, and four new renewals. Also what finishes a change that somebody left open, or shuts out
   * whoever used one, or calls off a goodbye. `heals` says which, for the words at the end. `off`: the goodbye's number.
   * `coins`: another site put some here, and they can't be sent yet.
   */
  | { kind: 'renew'; heals?: 'open' | 'loose' | 'leaving' | 'coins'; off?: string }
  /** Be able to receive one more coin. "CODE:ISSUER". */
  | { kind: 'coin'; coin: string }
  /** Take an empty one off the address again. */
  | { kind: 'drop'; coin: string }
  /** Let the guard send from this collection. Renewals don't carry it, so it's asked again after half a year. */
  | { kind: 'collection'; collection: string }
  /**
   * Cut off devices, or old words. `keep`: every key the person saw and left alone. One that isn't in it joined behind
   * their back, maybe from the very device they lost, so it goes too. `was`: what `keys` were, if not devices.
   * `rest`: they asked for nothing else to stay, so a key only this device knows about goes as well.
   */
  | { kind: 'remove'; keys: string[]; keep: string[]; was?: 'words' | 'passkey'; rest?: boolean }
  /** The address goes to a normal key, and we have nothing to do with it anymore. */
  | { kind: 'leave'; to: string }

/** Or open for ten minutes, so that another site can ask for something. Only `openFor` does that. */
type Doing = Want | { kind: 'visit' }

export type Step = 'reading' | 'storing' | 'opening' | 'changing' | 'done'

interface Asked {
  stellar: Stellar
  server: OurServer
  keys: Keys
  wallet: Locked
  /** Safes this device saw before. They're public, and a stolen device can push the live one out of the guard. */
  seen?: Safe[]
}

const PACE = 700
/** Nothing moved on Stellar for this long, whatever our server says: this device takes over. */
const QUIET = 20_000
/** How long "done" waits for our server to take the new renewals. It goes on trying behind it. */
const HAND_IN = 6_000
/** With no progress for this long, it stops and says so. Our server may still finish it. */
const PATIENCE = 90_000
/** How often the history is asked again while it's behind, about once a second. Cutting off a thief waits for less. */
const BEHIND = 25
const HURRY = 3
/** Someone else changing the same wallet can get in the way this often before we say so. */
const TIMES = 3
/** Permissions taken back in one change, and how many changes in a row that may take. */
const MOST_ENDS = 20
const ROUNDS = 8
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
const stop = (code: Unfinished['reason']['code'], detail: string) => new Unfinished({ code, detail })

interface Seen {
  state: GuardState
  account: AccountState
  coins: string[]
  way: Way
  /** Permissions somebody gave to strangers while the account was open. */
  given: Awaited<ReturnType<typeof outsiders>>
  /** How much there is of each. */
  held: ReadonlyMap<string, bigint>
  /** A coin may be missing: the history was still behind when we couldn't wait any longer. */
  behind: boolean
}

/**
 * The account, and the coins it has at that same moment. Its coins come from Stellar's history, which can be a few
 * blocks behind. A coin that's missing there would keep our guard's permission when someone leaves, or never have it
 * renewed. So the two answers have to tell the same story.
 */
async function accountWithCoins(stellar: Stellar, owner: string, hurry = false) {
  for (let i = 0; ; i++) {
    const [account, held] = await Promise.all([
      readAccount(stellar, owner),
      readCoins(stellar.network, owner),
    ])
    if (held.sequence === account.sequence.toString() && held.things === account.things)
      return { account, held, behind: false }
    if (hurry && i >= HURRY) return { account, held, behind: true }
    if (i >= BEHIND) throw stop('busy', 'behind')
    await wait(TIME.record)
  }
}

async function see(p: Asked, want?: Doing): Promise<Seen> {
  const { stellar, server, keys, wallet, seen = [] } = p
  const hurry = want?.kind === 'remove'
  const { passphrase } = stellar.network
  const [state, { account, held, behind }] = await Promise.all([
    readGuard(stellar, wallet.guard),
    accountWithCoins(stellar, wallet.owner, hurry),
  ])
  if (state?.owner !== wallet.owner) throw stop('not-allowed', 'no-guard')
  const me = nameOf(keys)
  if (!state.keys.includes(me)) throw stop('key-removed', 'not-listed')
  const coins = held.coins.map((c) => c.id)
  // Whoever may take a coin before it's added can take it after.
  const soon = want?.kind === 'coin' ? [want.coin] : []
  const look = (safes: Safe[]) => findWay(safes, account.signers, me, keys.sealing, passphrase)
  /** The one this device made itself, worked out again, for when it's in nobody's hands anymore. */
  const mine = () => {
    const place = { owner: wallet.owner, number: account.sequence, passphrase }
    const secret = nextSecret(keys.sealing, place, state.keys)
    const ways = openings(wallet.owner, account.sequence, secret, passphrase)
    return makeSafe(ways, secret, [{ key: me, to: keys.sealing.publicKey }])
  }
  const [others, given] = await Promise.all([
    look([...state.safes, ...seen]) ? [] : server.safes(wallet.network, wallet.guard).catch(() => []),
    strangers(stellar, server, wallet, [...coins, ...soon]),
  ])
  const way =
    look([...state.safes, ...seen]) ??
    look([...others.map((x) => readSafe(xdr.ScVal.fromXdr(x, 'base64'))), mine()])
  // A wallet that was never locked has none either.
  if (!way) throw stop('not-allowed', 'no-way-in')
  const units = new Map(held.coins.map((c) => [c.id, toUnits(c.amount)]))
  return { state, account, coins, way, given, held: units, behind }
}

/**
 * Who else may take its coins. Only an open account can have said so, so there should be nobody. One that can't be taken
 * back is only on a coin this address doesn't have, so it's nothing to act on.
 */
const strangers = async (
  stellar: Stellar,
  server: OurServer,
  { network, owner, guard }: Locked,
  coins: string[],
) => {
  // It has seen everything. Stellar's own log goes back a week, which is plenty for what happened just now.
  const given = (await server.permissions(network, owner).catch(() => undefined))?.given
  return (await outsiders(stellar, owner, { guard, coins, given })).filter((g) => !g.stays)
}

/**
 * How it stands, for a screen that only looks. `open`: a change was left unfinished, and any key can finish it.
 * `loose`: someone who shouldn't can still get in, because the change that shuts them out never ran.
 */
export async function standing(p: Asked): Promise<'fine' | 'open' | 'spare' | 'loose'> {
  const { state, account, way, given } = await see(p)
  if (way.at !== 'locked') return way.at
  const kept = state.safes.some((s) => s.id === way.safe.id)
  const known = Object.keys(way.safe.secrets).every((k) => state.keys.includes(k))
  return kept && known && shut(account) && !given.length ? 'fine' : 'loose'
}

/** What anyone can see about a wallet, with no key. */
export interface Health {
  /** By name, the first one made first. */
  keys: string[]
  /** `renews`: permission for a coin runs out soon, so the waiting renewals didn't do their work. */
  stands: 'fine' | 'open' | 'loose' | 'renews' | 'left'
  coins: { id: string; until: number }[]
  /** It's `loose` only because of something that isn't a coin of Stellar's own. The account itself is shut. */
  lent?: true
  /** It's `open` for another site, and closes by itself. */
  visit?: true
  /** Whether it may send from the collection somebody asked about. */
  gives?: boolean
  /** When the first of its permissions ends, as a time. Missing if it has none. */
  ends?: number
  /** Coins another site put here, if that's all there is. They can't be sent before they have a permission too. */
  added?: string[]
}

/** With this little left, somebody should look. The last renewal came 13 days before the end. */
const LATE = TIME.renews

export async function health(
  stellar: Stellar,
  server: OurServer,
  wallet: Locked,
  want?: Want,
): Promise<Health> {
  const { owner, guard } = wallet
  const [state, account, held] = await Promise.all([
    readGuard(stellar, guard),
    readAccount(stellar, owner),
    readCoins(stellar.network, owner),
  ])
  if (!state) throw stop('not-allowed', 'no-guard')
  const ids = held.coins.map((c) => c.id)
  const [now, given, gives] = await Promise.all([
    readPermissions(
      stellar,
      ids.map((id) => coinContract(id, stellar.network.passphrase)),
      owner,
      guard,
    ),
    strangers(stellar, server, wallet, ids),
    want?.kind === 'collection' ? mayGive(stellar, owner, guard, want.collection) : undefined,
  ])
  const coins = ids.map((id, i) => ({ id, until: (now[i]?.amount ?? 0n) > 0n ? (now[i]?.until ?? 0) : 0 }))
  const works = coins.filter((c) => c.until > state.block)
  const first = Math.min(...works.map((c) => c.until))
  const ends = works.length ? Date.now() + (first - state.block) * TIME.block : undefined
  const added = works.length ? coins.filter((c) => c.until <= state.block).map((c) => c.id) : []
  const on = account.signers.filter((s) => s.weight > 0)
  const live = liveSafe(state.safes, on)
  const closed = !!live && Object.keys(live.secrets).every((k) => state.keys.includes(k)) && shut(account)
  const stands = on.some((s) => s.kind === 'key')
    ? account.thresholds.every((t) => t === 0)
      ? 'left'
      : 'open'
    : !closed || given.length
      ? 'loose'
      : !ends || added.length || ends - Date.now() < LATE
        ? 'renews'
        : 'fine'
  return {
    ...{ keys: state.keys, stands, coins },
    ...(stands === 'loose' && closed && !given.some((g) => g.real) && { lent: true as const }),
    ...(gives !== undefined && { gives }),
    ...(stands === 'open' &&
      on.some((s) => s.kind === 'key' && s.weight === LIMITS[0]) && { visit: true as const }),
    ...(ends && { ends }),
    ...(stands === 'renews' && ends && ends - Date.now() >= LATE && { added }),
  }
}

/** Whether Stellar shows what somebody wanted at `at`. */
export const achieved = (want: Want, h: Health, at: number) =>
  want.kind === 'leave'
    ? h.stands === 'left'
    : h.stands !== 'open' &&
      // A device that's cut off is out, whatever a stranger's contract still says.
      (h.stands !== 'loose' || (want.kind === 'remove' && !!h.lent)) &&
      (want.kind === 'remove'
        ? h.keys.every((k) => want.keep.includes(k) && !want.keys.includes(k))
        : want.kind === 'coin'
          ? h.coins.some((c) => c.id === want.coin && c.until > 0)
          : want.kind === 'drop'
            ? !h.coins.some((c) => c.id === want.coin)
            : want.kind === 'collection'
              ? h.gives === true
              : // A permission given after that ends later than one given before it could.
                (h.ends ?? 0) > at + (BLOCKS.lease - BLOCKS.approval * 2) * TIME.block)

/** Nothing can sign for it but papers it agreed to. */
const shut = (a: AccountState) =>
  a.oldKey === 0 &&
  a.thresholds.every((t, i) => t === LIMITS[i]) &&
  a.signers.length <= PAPERS &&
  a.signers.every((s) => s.kind === 'approved')

interface Asking<W extends Doing = Doing> extends Asked {
  want: W
  /** `alone`: our server isn't doing it, so this device has to stay. */
  step?: (s: Step, alone?: boolean) => void
  /** Writes down which change this is, before anyone else is given it. */
  keep?: (id: string) => void | Promise<void>
  /** Only the proofs shorten this, to see in a minute what normally takes months. */
  every?: number
}

/** A loan, money that's lent out, or a trade. Whoever leaves could never end it: it listens to the guard, and that one stops. */
async function stillOpen(network: Asking<Want>['stellar']['network'], w: Locked): Promise<boolean> {
  const pocket = pocketOn(network.id, w)
  const [pool, trades] = await Promise.all([
    readLent(network, w.guard),
    hasTrades(network.id) ? readTrades(network, { guard: w.guard, ...(pocket && { pocket }) }) : undefined,
  ])
  return hasAny(pool) || !!trades?.open.length || !!trades?.waiting?.length
}

export async function change(p: Asking<Want>): Promise<void> {
  p.step?.('reading')
  let why: End | 'open' | 'visiting' = 'open'
  let { want } = p
  /** What we already took back, or couldn't. A stranger's contract can say it's still there for ever. */
  const tried = new Set<string>()
  for (let [i, round] = [0, 0]; i < TIMES && round < ROUNDS; round++) {
    const seen = await see(p, want)
    // After leaving nobody can take anything back. So when there's too much for one change, that goes first.
    const crowd = seen.given.filter((g) => g.real).length > MOST_ENDS
    const doing: Want = want.kind === 'leave' && crowd ? { kind: 'renew' } : want
    const coins = want.kind === 'coin' && !seen.coins.includes(want.coin) ? 1 : 0
    const missing = lacks(seen.account, want.kind === 'leave' ? 1 : PAPERS, coins)
    if (missing > 0n) throw stop('too-little', missing.toString())
    if (want.kind === 'coin') {
      // Without our server, a coin that has a contract still works.
      const a = await p.server.coin(p.wallet.network, want.coin).catch(() => undefined)
      if (a && !a.ok) throw new Unfinished(a.reason)
    }
    if (want.kind === 'drop') {
      const { coin } = want
      if (seen.held.get(coin)) throw stop('not-allowed', 'coin-left')
      // What's in the pool comes back to this address, and it couldn't.
      const { mine, vaults = [] } = await readLent(p.stellar.network, p.wallet.guard)
      if (
        [mine?.lent, mine?.down, mine?.owed].some((all) => (all?.[coin] ?? 0n) > 0n) ||
        vaults.some((v) => v.coin === coin && v.shares > 0n)
      )
        throw stop('not-allowed', 'coin-lent')
    }
    if (want.kind === 'renew' || want.kind === 'coin')
      await prepared(p, seen.coins, want.kind === 'renew' && want.heals === 'coins')
    // It belongs to the guard they're leaving, so only their passkey could ever bring it home.
    if (want.kind === 'leave' && (await stillOpen(p.stellar.network, p.wallet)))
      throw stop('not-allowed', 'still-open')
    const made = await papers({ ...p, want: doing }, seen)
    await p.keep?.(made.parts.id)
    why = await run(p, made)
    if (why === 'over') {
      for (const id of made.ends) tried.add(id)
      // He had until the block before this one, and the server that's asked next may not have it yet.
      if (want.kind === 'remove') await wait(TIME.block)
      const ids = want.kind === 'coin' ? [...seen.coins, want.coin] : seen.coins
      const left = doing.kind === 'leave' ? [] : await strangers(p.stellar, p.server, p.wallet, ids)
      const real = left.some((g) => g.real)
      // What a stranger's contract keeps saying can't hold anyone up for ever.
      const more = left.some((g) => !tried.has(permissionId(g))) && round < TIMES - 1
      if (doing === want && !seen.behind && !real && !more) {
        if (p.want.kind === 'collection' && !(await allowed(p, p.want.collection)))
          throw stop('not-allowed', 'collection')
        // Every step gets one try, and the address closes whether it worked or not.
        if (p.want.kind === 'drop' && (await hasIt(p, p.want.coin))) throw stop('not-allowed', 'coin-stays')
        return p.step?.('done')
      }
      // Whoever was cut off used the moment it was open to let someone take coins later. One more takes that back, and
      // brings in a coin we didn't know of yet.
      if (doing === want) want = { kind: 'renew' }
      why = 'strangers'
      continue
    }
    if (why === 'too-little') throw stop('too-little', '')
    i++
    // Someone else's hand was in it. Everything is read and signed again, from where Stellar says it stands now.
  }
  throw stop('busy', why)
}

/** An address that's open for another site. All of it is public, so a device may keep it as it is. */
export interface Visit {
  /** The closing's hash. Our server knows it by this. */
  id: string
  /** Signed before it opened. Anyone may send it, and our server does when the time is over. */
  closing: string
}

/** Opens it for another site. Comes back once the weak key is in, with our server holding what closes it. */
export async function openFor(
  p: Omit<Asking, 'want' | 'every' | 'keep'> & {
    /** Writes it down, before anyone else is given it. */
    keep?: (v: Visit) => Promise<void>
  },
): Promise<Visit> {
  p.step?.('reading')
  const { keep, ...rest } = p
  const asking = { ...rest, want: { kind: 'visit' } } as const
  let why: End | 'open' | 'visiting' = 'open'
  for (let i = 0; i < TIMES; i++) {
    const seen = await see(asking)
    const missing = lacks(seen.account, PAPERS, 1)
    if (missing > 0n) throw stop('too-little', missing.toString())
    const made = await papers(asking, seen)
    const visit = { id: made.parts.id, closing: made.papers.closing }
    await keep?.(visit)
    why = await run(asking, made)
    if (why === 'visiting') {
      p.step?.('done')
      return visit
    }
    if (why === 'too-little') throw stop('too-little', '')
    // Our server went quiet once it was open, so this device closed it again.
    if (why === 'over') break
  }
  throw stop('busy', why)
}

/** The key that signs for a site, for as long as it's open. Nothing if it isn't. */
export async function visitKey(p: Asked): Promise<Keypair | undefined> {
  const { account, way } = await see(p, { kind: 'visit' })
  const key = appKey(way.secret)
  const id = hex(key.rawPublicKey())
  return account.signers.some((s) => s.kind === 'key' && s.id === id && s.weight > 0) ? key : undefined
}

/**
 * How an address stands that was to be opened for a site. A locked one has no key on it, before as well as after. Its
 * number tells which: it only gets as far as the closing's once that has landed, or a later change has. So a server
 * that's behind can't make it look closed.
 */
export async function standsAt(
  stellar: Stellar,
  owner: string,
  { closing }: Pick<Visit, 'closing'>,
): Promise<'before' | 'open' | 'shut'> {
  const { signers, sequence } = await readAccount(stellar, owner)
  if (signers.some((s) => s.kind === 'key' && s.weight > 0)) return 'open'
  return sequence < BigInt(new Transaction(closing, stellar.network.passphrase).sequence) ? 'before' : 'shut'
}

/** Sends the closing without our server. It pays for itself. */
export async function closeNow(stellar: Stellar, owner: string, { closing }: Visit) {
  const account = await readAccount(stellar, owner)
  const t = new Transaction(closing, stellar.network.passphrase)
  if (account.signers.some((s) => s.kind === 'key' && s.weight > 0))
    await send(stellar, signedFor(t, account))
}

/** What Stellar says can be a few seconds behind. */
async function allowed({ stellar, wallet }: Asking, collection: string) {
  for (let i = 0; i < 8; i++, await wait(1_000))
    if (await mayGive(stellar, wallet.owner, wallet.guard, collection).catch(() => false)) return true
  return false
}

const hasIt = async ({ stellar, wallet }: Asking, coin: string) =>
  (await accountWithCoins(stellar, wallet.owner)).held.coins.some((c) => c.id === coin)

/**
 * Has our server give a contract to what another site put here. One that can't have it only leaves itself out. `all`:
 * it's what they asked for, so then it has to work.
 */
async function prepared(p: Asking, coins: string[], all: boolean) {
  const { stellar, server } = p
  const { network, owner, guard } = p.wallet
  const contracts = coins.map((id) => coinContract(id, stellar.network.passphrase))
  const now = await readPermissions(stellar, contracts, owner, guard)
  const added = coins.filter((id, i) => id !== 'native' && !now[i]?.amount)
  const got = await Promise.all(added.map((id) => server.coin(network, id).catch(() => undefined)))
  for (const a of got) if (all && !a?.ok) throw a ? new Unfinished(a.reason) : stop('busy', 'coin')
}

/**
 * The coins a permission can be for, and the one each has now. One that another site put here may have no contract, and
 * a permission that names it would be worth nothing for all the others. Those that have one already go first.
 */
async function movable(stellar: Stellar, coins: string[], owner: string, guard: string) {
  const { passphrase } = stellar.network
  const contracts = coins.map((id) => coinContract(id, passphrase))
  const keys = coins.map((id) => contractKey(id, passphrase))
  const [now, { entries }] = await Promise.all([
    readPermissions(stellar, contracts, owner, guard),
    stellar.ask((s) => s.getLedgerEntries(...keys)),
  ])
  const there = new Set(entries.map((e) => e.key.toXdr('base64')))
  return contracts
    .map((contract, i) => ({
      contract,
      amount: 0n,
      until: 0,
      ...now[i],
      key: keys[i]?.toXdr('base64') ?? '',
    }))
    .filter((c) => there.has(c.key))
    .sort((a, b) => Number(b.amount > 0n) - Number(a.amount > 0n))
    .slice(0, MOST_COINS)
}

interface Made {
  papers: ChangePapers
  parts: Parts
  /** What stores the next safe, and that safe's name. Missing when someone's leaving. */
  store?: { tree: Tree; id: string }
  secret: Uint8Array
  /** Strangers' permissions it takes back, and those it can't. One that has to wait for another change isn't in it. */
  ends: string[]
}

const paper = (transaction: Transaction): Paper => ({ transaction, hash: hex(transaction.hash()) })

/** Everything this change will ever need, signed. Nothing has happened yet when this comes back. */
async function papers(p: Asking, { state, account, coins, way, given }: Seen): Promise<Made> {
  const { stellar, server, keys, wallet, want } = p
  const { passphrase } = stellar.network
  const { owner, guard } = wallet
  const { secret, ways } = way
  const me = nameOf(keys)
  if (want.kind === 'remove' && want.keys.includes(me)) throw stop('not-allowed', 'yourself')
  // Stellar has no way to put an address's own first key back this way: it would stay open.
  if (want.kind === 'leave' && want.to === owner) throw stop('not-allowed', 'old-key')

  const during: During = { owner, ways, secret, account, passphrase }
  const now = await movable(stellar, coins, owner, guard)
  const contracts = now.map((c) => c.contract)
  const strong = strongKeys(secret).map((k) => hex(k.rawPublicKey()))
  const base = room(during).closing
  const ended: string[] = []
  const whole = (
    middle: Transaction[],
    close: Transaction,
    after: string[],
    {
      waiting = [],
      releases = [],
      last = 0,
    }: { waiting?: Transaction[]; releases?: string[]; last?: number } = {},
  ) => {
    const opening = way.at === 'locked' ? ways.first : undefined
    const spare = way.at === 'open' ? undefined : ways.spare
    const parts: Parts = {
      id: hex(close.hash()),
      ...(opening && { opening: paper(opening) }),
      ...(spare && { spare: paper(spare) }),
      middle: middle.map((t, i) => ({
        ...paper(t),
        ...(i >= middle.length - last && { releases: true }),
      })),
      closing: paper(close),
      renewals: waiting.map(paper),
      strong,
      after,
      leaves: want.kind === 'leave',
      releases,
      ...(want.kind === 'visit' && { visit: hex(appKey(secret).rawPublicKey()) }),
    }
    const papers: ChangePapers = {
      guard,
      ...(opening && { opening: opening.toXdr() }),
      ...(spare && { spare: spare.toXdr() }),
      middle: middle.map((t) => t.toXdr()),
      closing: close.toXdr(),
      renewals: waiting.map((t) => t.toXdr()),
    }
    return { papers, parts, secret, ends: ended }
  }

  const calls = guardCalls(guard)
  // What a stranger was allowed goes first.
  const inOrder = (list: (Tree | Fair)[]) =>
    Promise.all(
      list.map((x, at) =>
        'data' in x ? asWeighed({ ...during, at }, x) : does(stellar, { ...during, call: x, at }),
      ),
    )
  /** One on a stranger's own contract is only worth a little: nobody can take a real coin with it. */
  const ends = async () => {
    const real = given.filter((g) => g.real).slice(0, MOST_ENDS)
    const strange: Fair[] = []
    let left = DEAREST
    const others = given.filter((g) => !g.real).slice(0, MOST_ENDS)
    const weighed = await Promise.all(
      others.map(async (g) => [g, await fair(stellar, owner, takeBack(owner, g, state.block))] as const),
    )
    for (const [g, f] of weighed) {
      if (f && (f.data.resourceFee > left || real.length + strange.length >= MOST_ENDS)) continue
      ended.push(permissionId(g))
      if (!f) continue
      left -= f.data.resourceFee
      strange.push(f)
    }
    ended.push(...real.map(permissionId))
    return [...real.map((g) => takeBack(owner, g, state.block)), ...strange]
  }

  if (want.kind === 'leave') {
    const live = now.filter((c) => c.amount > 0n).map((c) => c.contract)
    const release = calls.release(
      owner,
      live.map((coin) => ({ coin })),
    )
    // Twice, under two numbers. Nobody may leave while our guard can still move their coins.
    const known = await server.permissions(wallet.network, owner).catch(() => undefined)
    const sends = await collectionsOf(stellar, { owner, guard, given: known?.given ?? [] })
    // One that asks a fortune, or refuses, can't keep them here. Our guard only ever moves it for their own passkey.
    const back = await Promise.all(
      sends.map(async (collection) => {
        const back = await fair(stellar, owner, allowsAll({ collection, owner, guard, until: 0 }))
        return back ? [back] : []
      }),
    )
    // With nobody to look after it, the guard's code falls asleep, and waking it costs more than most people have. Each
    // coin takes the permission back by itself too. It's one step for each, so it's only done when it has to be.
    const alone = live.length > 0 && (await sleeps(stellar, state.code))
    const frees = alone
      ? live.map((contract) => takeBack(owner, { contract, to: guard, of: 'coin' }, state.block))
      : live.length
        ? [release, release]
        : []
    const middle = await inOrder([...(await ends()), ...back.flat(), ...frees])
    const to = hex(StrKey.decodeEd25519PublicKey(want.to))
    const last = frees.length
    return whole(middle, handOver({ ...during, to: want.to }), [to], { releases: live, last })
  }

  const adds = want.kind === 'coin' && !coins.includes(want.coin) ? want.coin : undefined
  if (adds && contracts.length >= MOST_COINS) throw stop('not-allowed', 'too-many-coins')
  const drops = want.kind === 'drop' && coins.includes(want.coin) ? want.coin : undefined
  const gone = drops && coinContract(drops, passphrase)
  const all = adds ? [...contracts, coinContract(adds, passphrase)] : contracts.filter((c) => c !== gone)
  const permit = { owner, guard, grants: all.map((coin): Grant => ({ coin })), block: state.block }
  // Cutting someone off has nothing in the middle: they may be racing us, and every block counts.
  const gives = want.kind !== 'remove' && want.kind !== 'visit'
  const middle = want.kind === 'remove' ? [] : await inOrder(await ends())
  if (adds) middle.push(accepts({ ...during, at: middle.length, coin: asset(adds) }))
  if (drops) middle.push(forgets({ ...during, at: middle.length, coin: asset(drops) }))
  if (gives) middle.push(await permits(stellar, { ...during, ...permit, at: middle.length }))
  // The permissions that stand stay as they are, so a visit has only this to do.
  if (want.kind === 'visit') middle.push(letsIn({ ...during, at: middle.length }))
  // Last, and on its own: a stranger's code can't get in the way of the wallet's own permissions.
  if (want.kind === 'collection') {
    const call = allowsAll({ collection: want.collection, owner, guard, until: leaseEnd(state.block) })
    const lets = await fair(stellar, owner, call)
    if (!lets) throw stop('not-allowed', 'too-dear')
    middle.push(asWeighed({ ...during, at: middle.length }, lets))
  }

  const stays = (k: string) =>
    want.kind !== 'remove' || k === me || (want.keep.includes(k) && !want.keys.includes(k))
  const stay = state.keys.filter(stays)
  const [readers, waiting] = await Promise.all([
    readReaders(stellar, guard, stay),
    renewals(stellar, {
      ...permit,
      base,
      every: p.every,
      // Opening the account kills every renewal that waited. The new ones start in time for the permissions that
      // stand now, even if giving them again fails.
      first:
        Math.min(...now.map((x) => (x.amount > 0n ? x.until : gives ? Number.POSITIVE_INFINITY : 0))) -
        (BLOCKS.lease - BLOCKS.renewal),
    }),
  ])
  // The same change tried again makes the same safe, and finds it stored. But one that somebody else can read by now is
  // no use against them: then it's another.
  const make = (n: number): { nextWays: Ways; safe: Safe } => {
    const fresh = nextSecret(keys.sealing, { owner, number: base, passphrase }, stay, n)
    const nextWays = openings(owner, base, fresh, passphrase)
    const safe = makeSafe(nextWays, fresh, readers)
    const there = state.safes.find((s) => s.id === safe.id)
    return !there || Object.keys(there.secrets).every((k) => stay.includes(k))
      ? { nextWays, safe }
      : make(n + 1)
  }
  const { nextWays, safe } = make(0)
  // The guard keeps the one named here and what came after it. Ours, unless somebody pushed it out.
  const from = state.safes.find((s) => s.id === way.safe.id) ?? (state.safes[0] as Safe)
  // If they're off the list already, only the door they know is left to change.
  const tree =
    stay.length < state.keys.length
      ? calls.keepOnly(stay, from.id, safeValue(safe))
      : calls.save(from.id, safeValue(safe))
  const signed = waiting.map((r) => r.transaction)
  const close = closing({ ...during, renewals: signed, next: nextWays })
  const after = [...signed, nextWays.first, nextWays.spare].map((t) => hex(t.hash()))
  return { ...whole(middle, close, after, { waiting: signed }), store: { tree, id: safe.id } }
}

/** A call only the guard's own key has to agree to. */
function approved(stellar: Stellar, guard: string, keys: Keys, tree: Tree, block: number) {
  const a = approval(guard, tree, block + BLOCKS.approval)
  const signed = withQuantumKey(a, keys, stellar.network.passphrase)
  return { job: toJob(stellar, a, [signed]), signed }
}

/**
 * The new renewals, for our server to keep. What it reads can be a few seconds behind, so it's asked again for a while.
 * Without them the wallet still works, but its owner has to renew it by hand when Home says so.
 */
async function handIn({ server, wallet }: Asking, papers: ChangePapers) {
  for (let i = 0; i < 8; i++, await wait(1_000 * i))
    if ((await server.change(wallet.network, papers).catch(() => undefined))?.ok) return
}

/** Only what Stellar shows counts. Our server's word is only used to go on sooner, never to wait longer. */
async function run(p: Asking, made: Made): Promise<End | 'open' | 'visiting'> {
  const { stellar, server, keys, wallet, step } = p
  const { network, owner, guard } = wallet
  const { parts, store: safe } = made
  const sent = new Set<string>()
  let job: Job | undefined
  let handed = false
  /** Our server said yes, so this device may go. */
  let taken = false
  /** Nobody else is working on it. */
  let alone = false
  let moved = Date.now()
  let last = ''
  let open = false
  for (;;) {
    const [account, state, left] = await Promise.all([
      readAccount(stellar, owner).catch(() => undefined),
      readGuard(stellar, guard).catch(() => undefined),
      parts.releases.length
        ? readPermissions(stellar, parts.releases, owner, guard).catch(() => undefined)
        : [],
    ])
    if (account && state && left) {
      const stored = !safe || state.safes.some((s) => s.id === safe.id)
      const released = left.every((x) => x.amount === 0n)
      const n = next(parts, account, { stored, released, sent, alone, stays: !alone })
      open = account.signers.some((s) => parts.strong.includes(s.id))
      if (n.do === 'stop') {
        // Our server missed it, so it doesn't have the new renewals yet.
        if (n.why === 'over' && alone && made.papers.renewals.length)
          await Promise.race([handIn(p, made.papers), wait(HAND_IN)])
        return n.why
      }
      if (n.do === 'wait') return 'visiting'
      const now = `${n.do} ${'as' in n ? n.as : ''} ${account.sequence}`
      if (now !== last) moved = Date.now()
      last = now
      // For a visit nobody takes over, so what our server has taken gets longer.
      const quiet = parts.visit && taken ? 3 * QUIET : QUIET
      if (!alone && Date.now() - moved > quiet) alone = true
      step?.(open ? 'changing' : taken || alone ? 'opening' : 'storing', alone)

      if (!alone && !stored && safe) {
        const asked = !!job
        job ??= approved(stellar, guard, keys, safe.tree, state.block).job
        const report = await (asked ? server.ask(network, job.id) : server.hand(job)).catch(() => undefined)
        const reason = report?.type === 'refused' ? report.reason : undefined
        const no = reason?.code
        // The guard said no, most likely because something changed in the same moment. Signed again, it may not. A no
        // that's about our server's money or time says nothing about the guard: then this device does it alone.
        if (no && no !== 'busy' && no !== 'limit' && reason?.detail !== TOO_DEAR) return 'overtaken'
        alone = !!no
      } else if (!alone && !handed) {
        handed = true
        const a = await server.change(network, made.papers).catch(() => undefined)
        taken = !!a?.ok
        // "Busy" can be another change to this wallet. If it is, something is about to move.
        alone = !a || (!a.ok && a.reason.code !== 'busy')
      } else if (!alone) {
        alone = (await server.changed(network, parts.id).catch(() => undefined))?.state === 'stopped'
      }

      // Nobody would be there to close it if this device went away, so without our server it doesn't open at all. This
      // stands right before anything is sent. Our server may still be at it, so it's told that nobody waits for it.
      if (alone && parts.visit && !open) {
        await Promise.race([server.callOff(network, parts.id).catch(() => undefined), wait(HAND_IN)])
        throw stop('busy', 'no-server')
      }

      if (alone && n.do === 'store') await store(p, made, account, state.block)
      if (alone && n.do === 'send') {
        // Once it's open there's no way back, so the guard is asked first whether it will take the next safe. It would
        // say yes while its code sleeps too, and the open address would have to pay for waking it.
        if (n.as === 'opening' && !stored) {
          if (await sleeps(stellar, state.code)) throw stop('not-allowed', 'asleep')
          if (!(await wouldStore(p, made, state.block))) return 'overtaken'
        }
        if (n.as === 'middle') sent.add(n.paper.hash)
        await send(stellar, signedFor(n.paper.transaction, account)).catch(() => undefined)
      }
    }
    if (Date.now() - moved > PATIENCE) throw stop('busy', open ? 'open' : 'not-started')
    await wait(PACE)
  }
}

const wouldStore = async ({ stellar, keys, wallet }: Asking, { store }: Made, block: number) =>
  !store ||
  dryRun(stellar, wallet.owner, store.tree, [
    approved(stellar, wallet.guard, keys, store.tree, block).signed,
  ]).then(
    () => true,
    () => false,
  )

/** Without our server the open account carries it, and pays. Numbers between the opening and the first step are free. */
async function store({ stellar, keys, wallet }: Asking, made: Made, account: AccountState, block: number) {
  if (!made.store) return
  const { signed } = approved(stellar, wallet.guard, keys, made.store.tree, block)
  const on = (id: string) => account.signers.some((s) => s.id === id)
  const key = strongKeys(made.secret).find((k) => on(hex(k.rawPublicKey())))
  if (!key) return
  await carry(stellar, key, account.sequence + 1n, made.store.tree, [signed], 60, wallet.owner)
    .then((t) => send(stellar, t))
    .catch(() => undefined)
}

/** What a new device shows the one that lets it in. All of it is public. */
export type DeviceCode = NewKey

/** The guard it joins, and the key its secrets go to. Its own signing key is what signs this. */
const joins = (guard: string, to: Uint8Array) => concatBytes(address(guard).toXdr(), sha256(to))

/** A key's own yes to joining a guard. */
export const deviceCode = (keys: Keys, guard: string): DeviceCode => ({
  key: keys.signing.publicKey,
  to: keys.sealing.publicKey,
  proof: sign(joins(guard, keys.sealing.publicKey), keys.signing, 'belong'),
})

/**
 * Twelve letters both devices show. They change if either key does. Slow on purpose: someone who got hold of the link
 * would have to find another device with the same letters while two people are looking at them.
 */
export const letters = (guard: string, code: DeviceCode) =>
  hex(pbkdf2(sha256, nameOfPublic(code.key, code.to), guard, { c: 50_000, dkLen: 6 })).replace(
    /(.{4})(?=.)/g,
    '$1 ',
  )

type Refused = Extract<Report, { type: 'refused' }>
/**
 * Hands an approval over, and waits for how it ends. Only Stellar says that a key is in, or that it's too late for it.
 * No answer from our server decides nothing: the approval may have arrived. It's the same paper every time, so it's
 * handed over until somebody has it.
 */
export async function decided(p: {
  hand: () => Promise<Report>
  ask: () => Promise<Report | undefined>
  /** `false` only once it can't happen anymore. */
  isIn: () => Promise<boolean | undefined>
  pace?: number
}): Promise<'in' | 'over' | Refused> {
  let has = false
  for (;;) {
    const report: Report | undefined = await (has ? p.ask() : p.hand()).catch(() => undefined)
    if (report?.type === 'refused') return report
    has ||= !!report
    const is = await p.isIn()
    if (is !== undefined) return is ? 'in' : 'over'
    await wait(p.pace ?? PACE)
  }
}

/** Another device, or backup words. Needs no opening: the new key only gets to read what the others can. */
export async function addKey(p: Asked & { add: DeviceCode }): Promise<void> {
  const { stellar, server, keys, wallet, add } = p
  const { guard, network } = wallet
  const { passphrase } = stellar.network
  const name = nameOfPublic(add.key, add.to)
  if (!verify(add.proof, joins(guard, add.to), add.key, 'belong')) throw stop('not-allowed', 'no-proof')
  const me = nameOf(keys)
  /** The last block in which something we signed can still let it in. */
  let usable = 0
  /** Whether Stellar has it in the list. Nothing while that can still change, or can't be read. */
  const isIn = async () => {
    const now = await readGuard(stellar, guard).catch(() => undefined)
    return now?.keys.includes(name) || (now && now.block > usable ? false : undefined)
  }
  const tries = async () => {
    let renewed = false
    for (let i = 0; i < TIMES + 2; i++) {
      const { state, account } = await see(p)
      if (state.keys.includes(name)) return
      let secrets: Record<string, Uint8Array>
      try {
        const all = state.safes.map((s) => ({ id: s.id, ...openSafe(s, me, keys.sealing, passphrase) }))
        // A change that stopped left a safe behind for a number that's still to come. Whoever joins now would read it,
        // and the next change could make the same one again. So that change is finished before anyone joins.
        if (all.some((s) => madeAt(s.ways) > account.sequence)) {
          if (renewed) await wait(1_000)
          else await change({ ...p, want: { kind: 'renew' } })
          renewed = true
          continue
        }
        secrets = Object.fromEntries(all.map((s) => [s.id, sealTo(add.to, s.secret, s.id)]))
      } catch (e) {
        // The guard wants one for each safe, and somebody stored one we can't read. A change replaces it.
        if (renewed) throw e
        renewed = true
        await change({ ...p, want: { kind: 'renew' } })
        continue
      }
      const { job } = approved(stellar, guard, keys, guardCalls(guard).addKey(add, secrets), state.block)
      usable = state.block + BLOCKS.approval
      const end = await decided({
        hand: () => server.hand(job),
        ask: () => server.ask(network, job.id),
        isIn,
      })
      if (end === 'in') return
      if (end === 'over') throw stop('busy', 'not-added')
      // Another change can store a new safe in the same moment. Then this one missed it, and goes again.
      if (i >= TIMES - 1) throw new Unfinished(end.reason)
      await wait(PACE)
    }
    throw stop('busy', 'not-added')
  }
  try {
    await tries()
  } catch (e) {
    // Told that it failed, they'd throw away words that open the wallet, or forget a stranger who gets in. So nobody
    // hears that before it can't happen anymore.
    while (usable) {
      const is = await isIn()
      if (is) return
      if (is === false) break
      await wait(PACE)
    }
    throw e
  }
}

export * from './pair.ts'
export { asLeft, type End, lacks, next, type Paper, type Parts } from './steps.ts'
