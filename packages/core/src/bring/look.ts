/**
 * Everything on an address that matters before its old key goes off for good. It only reads. What can't be read is
 * never taken for "nothing there": it throws, and the screen offers to look again.
 */
import { Address, Keypair, StrKey, scValToNative, xdr } from '@stellar/stellar-sdk'
import { asOwner } from '../chain/approval.ts'
import { coinContract } from '../chain/coin.ts'
import type { Tree } from '../chain/guard.ts'
import { mayGive } from '../chain/items.ts'
import { dryRun, Refused } from '../chain/send.ts'
import { block, codeOf as kindOf, ledgerKey, type Stellar } from '../chain/stellar.ts'
import { address, i128, u32 } from '../chain/value.ts'
import {
  BRING,
  DEAREST,
  LENDING,
  MOST_COINS,
  type Network,
  PAPERS,
  RESERVE,
  TIME,
  USDC,
} from '../config/index.ts'
import { toUnits } from '../money.ts'
import { get, ReadError } from '../read/index.ts'
import { type Given, givenFilter, inEvent, type Signed, signedIn } from './given.ts'

export interface Permission extends Given {
  /** The coin's short name, when it has one. */
  code?: string
  /** Who may take, from Stellar's public directory. */
  name?: string
  /** Smallest units. Missing for "as much as they like", and for collections. */
  amount?: bigint
  /**
   * It stays. `refuses`: its own contract won't take it back, or asks a fortune for it. `silent`: it won't say whether it still works.
   * `stranger`: only that contract says so. This address never signed for it, so we don't spend anything on it.
   */
  stays?: 'refuses' | 'silent' | 'stranger'
  /** On a coin of Stellar's own, whether the address holds it or not: what arrives later could be taken too. */
  real?: true
}
/** The same permission, whoever tells us about it. */
export const permissionId = (g: Given) => [g.contract, g.to, g.of, g.item].join()

/** What our server has written down about an address. */
export interface Known {
  given: Given[]
  /** The guards it has made for this address, finished or not. */
  guards: string[]
  /** The first block it was watching. */
  since?: number
}

export interface Offer {
  id: string
  /** Coin ids. */
  selling: string
  buying: string
  /** Exact decimal text. */
  amount: string
}

export interface FoundCoin {
  id: string
  code: string
  issuer?: string
  amount: string
  /** Its contract has never been made. Anyone can make it, once. */
  bare: boolean
  /** Whoever makes the coin can stop it moving, or take it back. */
  freezes: boolean
}

/** Shares in one of Stellar's own trading pools. Taking them out needs the old key. */
export interface Pool {
  id: string
  coins: [string, string]
  shares: string
  /** What they're worth right now, one amount per coin. */
  worth: [string, string]
}

/** Money sent so that it has to be picked up. */
export interface Waiting {
  id: string
  coin: string
  amount: string
  /** It can be picked up now, into a coin this address already holds. */
  ready: boolean
}

/** Money inside an app's own contract, where only this address can reach it. */
export interface Place {
  contract: string
  name?: string
  code?: string
  of: 'owes' | 'lent' | 'coin'
}

/** Why we can't do it, in the order they're checked. */
export type Stop =
  /** The old key is off, and it looks like a wallet of ours. */
  | 'safe'
  /** The old key is off, and not by us. */
  | 'off'
  | 'signers'
  /** It takes more than this one key to change the address. */
  | 'limits'
  /** It makes its own coin, which needs its key. */
  | 'makes-a-coin'
  /** It borrowed money that couldn't be paid back afterwards. */
  | 'owes'

export interface Found {
  owner: string
  /** The block it was read at. */
  block: number
  stop?: Stop
  /** A known service behind the other keys. */
  shared?: 'LOBSTR Vault' | 'StellarGuard'
  /** What the guard will be able to move. XLM first, then those with money in them. */
  coins: FoundCoin[]
  /** Too many for one wallet, so these stay where they are. */
  left: FoundCoin[]
  offers: Offer[]
  permissions: Permission[]
  pools: Pool[]
  waiting: Waiting[]
  places: Place[]
  /** Other addresses this same key signs for. They keep needing the old words. Missing when nobody could say. */
  signsFor?: string[]
  /** Smallest units of XLM missing before it can be done, and the most that putting it in order costs. */
  missing: bigint
  cost: bigint
  /** Whether it can receive dollars, or has room to start. */
  dollars: 'has' | 'fits' | 'no-room'
  /** Everything it signed itself was read from the first moment on, and what others sent for it from the second. */
  since: { signed: number; sent: number }
}

export interface Raw {
  sequence: string
  subentry_count: number
  num_sponsoring: number
  num_sponsored: number
  thresholds: { low_threshold: number; med_threshold: number; high_threshold: number }
  signers: { key: string; weight: number; type: string }[]
  balances: {
    asset_type: string
    liquidity_pool_id?: string
    asset_code?: string
    asset_issuer?: string
    balance: string
    is_clawback_enabled?: boolean
  }[]
}
interface Page<T> {
  _embedded: { records: (T & { paging_token: string })[] }
}
interface RawTransaction {
  envelope_xdr: string
}
interface RawPool {
  id: string
  total_shares: string
  reserves: [{ asset: string; amount: string }, { asset: string; amount: string }]
}
export interface When {
  unconditional?: boolean
  and?: When[]
  or?: When[]
  not?: When
  abs_before_epoch?: string
}
/** `predicate`: when this address may pick it up. */
export interface RawWaiting {
  id: string
  asset: string
  amount: string
  predicate?: When
}
/** What's on an address at this moment, whoever said so. */
export interface Now {
  raw: Raw
  offers: Offer[]
  /** It makes a coin of its own. */
  makes: boolean
  waiting: RawWaiting[]
  signsFor: string[] | undefined
}
interface RawAsset {
  asset_type: string
  asset_code?: string
  asset_issuer?: string
}

const VAULTS = {
  GA2T6GR7VXXXBETTERSAFETHANSORRYXXXPROTECTEDBYLOBSTRVAULT: 'LOBSTR Vault',
  GCVHEKSRASJBD6O2Z532LWH4N2ZLCBVDLLTLKSYCSMBLOYTNMEEGUARD: 'StellarGuard',
} as const

/** What a coin's maker may do to everybody who holds it, in the ledger's own numbers. */
const [STOPS, TAKES_BACK] = [2, 8]

/** The most each step of putting it in order costs. A coin's first contract is the dear one: 0.095 XLM on mainnet. */
const COST = { bare: 1_500_000n, other: 500_000n }
const ROWS = 200
const AT_ONCE = 8
/** Anyone can write a contract that says this address gave it something. Past this many, those are only noise. */
const STRANGERS = 20

async function read<T>(url: string, signal?: AbortSignal): Promise<T> {
  const r = await get(url, signal)
  if (!r.ok) throw new ReadError(r.status === 429 || r.status >= 500 ? 'busy' : 'refused', `HTTP ${r.status}`)
  return (await r.json()) as T
}

/** A few at a time, so a public server doesn't turn us away. */
async function each<A, B>(list: readonly A[], work: (a: A) => Promise<B>): Promise<B[]> {
  const out: B[] = new Array(list.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(AT_ONCE, list.length) }, async () => {
      while (next < list.length) {
        const i = next++
        out[i] = await work(list[i] as A)
      }
    }),
  )
  return out
}

const idOf = (a: RawAsset) => (a.asset_type === 'native' ? 'native' : `${a.asset_code}:${a.asset_issuer}`)

/** `known`: from our server. `mine`: the guard being made now, whose permissions should stand. */
export async function look(
  stellar: Stellar,
  owner: string,
  { known, mine, signal }: { known?: Known; mine?: string; signal?: AbortSignal } = {},
): Promise<Found> {
  const { network } = stellar
  const newest = await block(stellar)
  const [{ raw, offers, makes, waiting: sent, signsFor }, signed, logged] = await Promise.all([
    readNow(stellar, owner, signal),
    signedSince(network, owner, newest, signal),
    loggedThisWeek(stellar, owner, newest),
  ])
  const waiting = sent.map((w) => ({
    ...{ id: w.id, coin: w.asset, amount: w.amount },
    ready: !!w.predicate && allowed(w.predicate, Date.now() / 1_000),
  }))
  const [coins, pools] = await Promise.all([readCoins(stellar, raw), readPools(network, raw, signal)])
  const kept = coins.slice(0, MOST_COINS)
  const contracts = new Map(coins.map((c) => [coinContract(c.id, network.passphrase), c.code]))
  const ours = (known?.guards ?? []).flatMap((to) =>
    [...contracts.keys()].map((contract): Given => ({ contract, to, of: 'coin' })),
  )
  // Somebody may be flooding the log to hide one. Then it takes somebody who saw everything as it happened.
  if (!logged.whole && !(known?.since && known.since <= newest - BRING.week))
    throw new ReadError('busy', 'Too much in the log')
  const told = [...logged.given, ...(known?.given ?? [])]
  const certain = [...signed.given, ...ours, ...told.filter((g) => contracts.has(g.contract))]
  const strangers = told.filter((g) => !contracts.has(g.contract))
  const sure = new Set(certain.map(permissionId))
  const given = [...certain, ...once(strangers.filter((g) => !sure.has(permissionId(g)))).slice(0, STRANGERS)]
  const [permissions, places] = await Promise.all([
    standing(stellar, owner, once(given.filter((g) => g.to !== mine)), contracts, newest, sure),
    readPlaces(stellar, owner, signed.contracts, contracts),
  ])

  const xlm = toUnits(raw.balances.find((b) => b.asset_type === 'native')?.balance ?? '0')
  const things = BigInt(raw.subentry_count - offers.length + raw.num_sponsoring - raw.num_sponsored)
  const small = permissions.length + pools.length + (offers.length ? 1 : 0) + (waiting.length ? 1 : 0)
  const cost = BigInt(kept.filter((c) => c.bare).length) * COST.bare + BigInt(small) * COST.other
  const need = (2n + things + BigInt(PAPERS)) * RESERVE.each + RESERVE.change + cost
  const has = raw.balances.some((b) => idOf(b) === USDC[network.id])
  const fits = kept.length < MOST_COINS && xlm >= need + RESERVE.each
  const time = (from: number) => Date.now() - (newest - from) * TIME.block
  return {
    owner,
    block: newest,
    ...stopOf(raw, owner, { makes, owes: places.some((p) => p.of === 'owes') }),
    coins: kept,
    left: coins.slice(MOST_COINS),
    offers,
    permissions,
    pools,
    waiting: waiting.map((w) => ({ ...w, ready: w.ready && coins.some((c) => c.id === w.coin) })),
    places,
    ...(signsFor && { signsFor }),
    missing: xlm < need ? need - xlm : 0n,
    cost,
    dollars: has ? 'has' : fits ? 'fits' : 'no-room',
    since: {
      signed: time(newest - BRING.oldest),
      sent: time(Math.max(Math.min(known?.since ?? newest, newest - BRING.week), newest - BRING.oldest)),
    },
  }
}

const once = (list: Given[]) => [...new Map(list.map((g) => [permissionId(g), g] as const)).values()]

function stopOf(
  raw: Raw,
  owner: string,
  { makes, owes }: { makes: boolean; owes: boolean },
): Pick<Found, 'stop' | 'shared'> {
  const mine = raw.signers.find((s) => s.key === owner)?.weight ?? 0
  const others = raw.signers.filter((s) => s.key !== owner && s.weight > 0)
  if (mine === 0) {
    // A key can be switched off for many reasons. Only this exact shape is ours.
    const ours = others.length === PAPERS && others.every((s) => s.type === 'preauth_tx')
    return { stop: ours ? 'safe' : 'off' }
  }
  const shared = others.map((s) => VAULTS[s.key as keyof typeof VAULTS]).find(Boolean)
  if (others.length) return { stop: 'signers', ...(shared && { shared }) }
  const { low_threshold, med_threshold, high_threshold } = raw.thresholds
  if (mine < Math.max(low_threshold, med_threshold, high_threshold)) return { stop: 'limits' }
  if (makes) return { stop: 'makes-a-coin' }
  return owes ? { stop: 'owes' } : {}
}

/** Every page of a list, one after the other. */
async function pages<T>(url: string, signal?: AbortSignal): Promise<T[]> {
  const all: T[] = []
  for (let cursor = ''; ; ) {
    const page = await read<Page<T>>(`${url}limit=${ROWS}${cursor && `&cursor=${cursor}`}`, signal)
    const rows = page._embedded.records
    all.push(...rows)
    if (rows.length < ROWS) return all
    cursor = rows.at(-1)?.paging_token ?? ''
  }
}

/** From the public account service, or from the ledger itself while that one is down. */
async function readNow(stellar: Stellar, owner: string, signal?: AbortSignal): Promise<Now> {
  try {
    return await asked(stellar.network, owner, signal)
  } catch (e) {
    if (signal?.aborted || !(e instanceof ReadError) || e.problem !== 'busy') throw e
    const { nowFromLedger } = await import('./ledger.ts')
    const now = await nowFromLedger(stellar, owner, signal).catch(() => undefined)
    if (!now) throw e
    return now
  }
}

async function asked({ horizon }: Network, owner: string, signal?: AbortSignal): Promise<Now> {
  const at = `${horizon}/accounts/${owner}`
  const [raw, offers, made, waiting, others] = await Promise.all([
    read<Raw>(at, signal),
    readOffers(at, signal),
    read<Page<object>>(`${horizon}/assets?asset_issuer=${owner}&limit=1`, signal),
    // One page. Most of these are adverts nobody asked for.
    read<Page<RawWaiting & { claimants: { destination: string; predicate: When }[] }>>(
      `${horizon}/claimable_balances?claimant=${owner}&limit=${ROWS}`,
      signal,
    ),
    read<Page<{ id: string }>>(`${horizon}/accounts?signer=${owner}&limit=${ROWS}`, signal),
  ])
  return {
    ...{ raw, offers, makes: made._embedded.records.length > 0 },
    waiting: waiting._embedded.records.map(({ id, asset, amount, claimants }) => ({
      ...{ id, asset, amount },
      predicate: claimants.find((c) => c.destination === owner)?.predicate,
    })),
    signsFor: others._embedded.records.map((r) => r.id).filter((id) => id !== owner),
  }
}

const allowed = (w: When, now: number): boolean => {
  if (w.unconditional) return true
  if (w.and) return w.and.every((x) => allowed(x, now))
  if (w.or) return w.or.some((x) => allowed(x, now))
  if (w.not) return !allowed(w.not, now)
  return now < Number(w.abs_before_epoch ?? 0)
}

const readPools = (network: Network, raw: Raw, signal?: AbortSignal): Promise<Pool[]> =>
  each(
    raw.balances.filter((b) => b.liquidity_pool_id && Number(b.balance) > 0),
    async (b) => {
      const p = await read<RawPool>(`${network.horizon}/liquidity_pools/${b.liquidity_pool_id}`, signal)
      const [x, y] = p.reserves
      const part = (all: string) =>
        toDecimal((toUnits(all) * toUnits(b.balance)) / (toUnits(p.total_shares) || 1n))
      return {
        id: p.id,
        coins: [x.asset, y.asset],
        shares: b.balance,
        worth: [part(x.amount), part(y.amount)],
      }
    },
  )
const toDecimal = (units: bigint) => `${units / 10_000_000n}.${String(units % 10_000_000n).padStart(7, '0')}`

const readOffers = async (at: string, signal?: AbortSignal): Promise<Offer[]> =>
  (
    await pages<{ id: string; selling: RawAsset; buying: RawAsset; amount: string }>(`${at}/offers?`, signal)
  ).map((o) => ({ id: String(o.id), selling: idOf(o.selling), buying: idOf(o.buying), amount: o.amount }))

/** XLM, then coins with money in them, then the empty ones. */
async function readCoins(stellar: Stellar, raw: Raw): Promise<FoundCoin[]> {
  const { network } = stellar
  const held = raw.balances
    .filter((b) => b.asset_type !== 'liquidity_pool_shares')
    .map((b) => ({ id: idOf(b), code: b.asset_code ?? 'XLM', issuer: b.asset_issuer, b }))
    .sort((x, y) => rank(x.id, x.b.balance) - rank(y.id, y.b.balance))
  const instance = xdr.ScVal.scvLedgerKeyContractInstance()
  const contracts = held.map((c) => coinContract(c.id, network.passphrase))
  const makers = [...new Set(held.flatMap((c) => c.issuer ?? []))]
  const itself = (g: string) =>
    xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId: Keypair.fromPublicKey(g).xdrPublicKey() }))
  const [{ entries }, { entries: accounts }] = await Promise.all([
    stellar.ask((s) => s.getLedgerEntries(...contracts.map((c) => ledgerKey(c, instance, 'persistent')))),
    makers.length
      ? stellar.ask((s) => s.getLedgerEntries(...makers.map(itself)))
      : Promise.resolve({ entries: [] }),
  ])
  // A maker whose account is closed can do nothing anymore.
  const freezers = new Set(
    accounts.flatMap(({ val }) =>
      val.type === 'account' && val.value.flags & (STOPS | TAKES_BACK)
        ? [StrKey.encodeEd25519PublicKey(val.value.accountId.value.toBytes())]
        : [],
    ),
  )
  const there = new Set(
    entries.flatMap((e) =>
      e.val.type === 'contractData' ? Address.fromScAddress(e.val.value.contract).toString() : [],
    ),
  )
  return held.map(({ id, code, issuer, b }, i) => ({
    id,
    code,
    ...(issuer && { issuer }),
    amount: b.balance,
    bare: !there.has(contracts[i] as string),
    freezes: !!issuer && !!(b.is_clawback_enabled || freezers.has(issuer)),
  }))
}
const rank = (id: string, amount: string) => (id === 'native' ? 0 : Number(amount) > 0 ? 1 : 2)

/**
 * Everything this address signed itself, as far back as a permission can live, however much that is. A busy address
 * has years of it, so once the first page is full the rest is read in several stretches at the same time.
 */
async function signedSince(network: Network, owner: string, newest: number, signal?: AbortSignal) {
  const all: Signed = { given: [], contracts: [] }
  const note = (rows: RawTransaction[]) => {
    for (const t of rows) {
      const s = signedIn(t.envelope_xdr, owner)
      all.given.push(...s.given)
      all.contracts.push(...s.contracts)
    }
  }
  const url = `${network.horizon}/accounts/${owner}/transactions?limit=${ROWS}`
  const from = Math.max(newest - BRING.oldest, 1)
  const first = (await read<Page<RawTransaction>>(`${url}&order=desc`, signal))._embedded.records
  note(first)
  const last = BigInt(first.at(-1)?.paging_token ?? 0)
  if (first.length < ROWS || last <= at(from)) return all

  const span = Math.ceil((Number(last >> 32n) - from + 1) / AT_ONCE)
  await each(
    Array.from({ length: AT_ONCE }, (_, i) => from + i * span),
    async (start) => {
      const end = at(start + span)
      for (let cursor = at(start); cursor < end; ) {
        const page = await read<Page<RawTransaction>>(`${url}&order=asc&cursor=${cursor}`, signal)
        const rows = page._embedded.records
        note(rows)
        if (rows.length < ROWS) return
        cursor = BigInt(rows.at(-1)?.paging_token ?? end)
      }
    },
  )
  return all
}
/** Where a block starts in Stellar's history. */
const at = (n: number) => BigInt(n) << 32n

/**
 * Stellar's log also shows permissions sent inside somebody else's transaction, but only for a week. Any contract can
 * announce that this address gave one, a million times. So this stops after a while, and says so: what our server
 * writes down can't be flooded, as it knows a real coin's word.
 */
async function loggedThisWeek(
  stellar: Stellar,
  owner: string,
  newest: number,
): Promise<{ given: Given[]; whole: boolean }> {
  const filters = givenFilter(address(owner))
  const SPAN = 10_000
  const MOST = 100
  const PAGES = 5
  let whole = true
  const starts = Array.from({ length: BRING.week / SPAN }, (_, i) => newest - (i + 1) * SPAN + 1)
  const found = await each(
    starts.filter((s) => s > 0),
    async (startLedger) => {
      const all: Given[] = []
      const end = startLedger + SPAN
      let cursor: string | undefined
      for (let n = 1; ; n++) {
        const page = await stellar.ask((s) =>
          s.getEvents(
            cursor ? { filters, cursor, limit: MOST } : { filters, startLedger, endLedger: end, limit: MOST },
          ),
        )
        for (const e of page.events) {
          const g = e.ledger < end ? inEvent(e) : undefined
          if (g?.from === owner) all.push(g)
        }
        if (page.events.length < MOST || (page.events.at(-1)?.ledger ?? end) >= end) return all
        if (n >= PAGES) {
          whole = false
          return all
        }
        cursor = page.cursor
      }
    },
  )
  return { given: found.flat(), whole }
}

/**
 * Everyone but our guard who may take something from a locked wallet. It was put in order before it was locked, so
 * these came from somebody who had it open. `given`: what our server wrote down.
 */
export async function outsiders(
  stellar: Stellar,
  owner: string,
  p: { guard: string; coins: string[]; given?: Given[] },
): Promise<Permission[]> {
  const { network } = stellar
  const newest = await block(stellar)
  const held = new Map(p.coins.map((id) => [coinContract(id, network.passphrase), id.split(':')[0] ?? id]))
  const [logged, signed] = await Promise.all([
    loggedThisWeek(stellar, owner, newest).catch((e) => {
      // Cutting off a stolen phone can't wait for this one, if our server has seen everything.
      if (!p.given) throw e
      return { given: [], whole: false }
    }),
    // All of it: a hundred tiny payments cost nothing, and would push the one that matters off the last page.
    signedSince(network, owner, newest),
  ])
  if (!logged.whole && !p.given) throw new ReadError('busy', 'Too much in the log')
  const told = [...logged.given, ...(p.given ?? [])].filter((g) => held.has(g.contract))
  const all = once([...signed.given, ...told].filter((g) => g.to !== p.guard))
  const found = await standing(stellar, owner, all, held, newest, new Set(all.map(permissionId)))
  return each(found, async (g) => {
    const real = held.has(g.contract) || (g.of === 'coin' && (await kindOf(stellar, g.contract)) === 'coin')
    return real ? { ...g, real } : g
  })
}

/** Collections that our own guard may send from. Someone who leaves takes that back too. */
export async function collectionsOf(
  stellar: Stellar,
  { owner, guard, given }: { owner: string; guard: string; given: Given[] },
): Promise<string[]> {
  const newest = await block(stellar)
  const [logged, signed] = await Promise.all([
    loggedThisWeek(stellar, owner, newest),
    signedSince(stellar.network, owner, newest),
  ])
  const all = [...signed.given, ...logged.given, ...given].filter(
    (g) => g.of === 'collection' && g.to === guard,
  )
  const found = await each([...new Set(all.map((g) => g.contract))], async (c) =>
    (await mayGive(stellar, owner, guard, c)) ? c : undefined,
  )
  return found.filter((c) => c !== undefined)
}

const call = (contract: string, name: string, args: xdr.ScVal[]): Tree => ({
  contract,
  function: name,
  args,
  inside: [],
})

/** The call that ends a permission. `now`: some coins won't take a date that has passed, even for nothing. */
export function takeBack(owner: string, p: Given, now: number): Tree {
  const who = [address(owner), address(p.to)]
  if (p.of === 'collection') return call(p.contract, 'approve_for_all', [...who, u32(0)])
  if (p.item) return call(p.contract, 'approve', [...who, xdr.ScVal.fromXdr(p.item, 'base64'), u32(0)])
  return call(p.contract, 'approve', [...who, i128(0n), u32(now + 1_000)])
}

/** More than any coin has: a permission this large was meant to be without limit. */
const NO_LIMIT = 10n ** 30n

/** The ones that still work, with what the person needs to know about each. `coins`: contract to short name. */
export async function standing(
  stellar: Stellar,
  owner: string,
  given: Given[],
  coins: ReadonlyMap<string, string>,
  now: number,
  /** Ids of the ones this address signed itself, or on coins it holds. */
  sure: ReadonlySet<string>,
): Promise<Permission[]> {
  const found = await each(given, async (g): Promise<Permission | undefined> => {
    const live = await works(stellar, owner, g, coins.has(g.contract))
    if (!live) return undefined
    const silent = live === 'silent'
    const stranger = !sure.has(permissionId(g))
    const [code, name, refused] = await Promise.all([
      coins.get(g.contract) ?? codeOf(stellar, owner, g.contract),
      nameOf(stellar.network, g.to),
      !silent && !stranger && refuses(stellar, owner, takeBack(owner, g, now)),
    ])
    const { contract, to, of, item } = g
    return {
      contract,
      to,
      of,
      ...(item && { item }),
      ...(code && { code }),
      ...(name && { name }),
      // Only the coins they hold are sure to count in Stellar's own seven places.
      ...(coins.has(contract) &&
        !silent &&
        live.amount !== undefined &&
        live.amount < NO_LIMIT && { amount: live.amount }),
      ...((silent || stranger || refused) && {
        stays: stranger ? 'stranger' : silent ? 'silent' : 'refuses',
      }),
    }
  })
  return found.filter((p) => p !== undefined)
}

/**
 * Asks the coin itself. Only "nothing", or a contract that isn't there, means there's no permission. A coin they hold
 * always answers, so when it doesn't, we don't know and have to ask again. A stranger's contract may never answer.
 */
async function works(
  stellar: Stellar,
  owner: string,
  g: Given,
  held: boolean,
): Promise<{ amount?: bigint } | 'silent' | undefined> {
  const who = [address(owner), address(g.to)]
  try {
    if (g.of === 'coin') {
      const amount = await ask<unknown>(stellar, owner, call(g.contract, 'allowance', who))
      if (typeof amount !== 'bigint') return 'silent'
      return amount > 0n ? { amount } : undefined
    }
    if (g.of === 'collection')
      return (await ask<boolean>(stellar, owner, call(g.contract, 'is_approved_for_all', who)))
        ? {}
        : undefined
    const item = xdr.ScVal.fromXdr(g.item ?? '', 'base64')
    const [holder, whose] = await Promise.all([
      ask<string | undefined>(stellar, owner, call(g.contract, 'get_approved', [item])),
      ask<string | undefined>(stellar, owner, call(g.contract, 'owner_of', [item])),
    ])
    return holder === g.to && whose === owner ? {} : undefined
  } catch (e) {
    if (!(e instanceof Refused)) throw e
    if (!(await exists(stellar, g.contract))) return undefined
    if (held) throw new ReadError('busy', e.message)
    return 'silent'
  }
}

const exists = async (stellar: Stellar, contract: string) => {
  const key = ledgerKey(contract, xdr.ScVal.scvLedgerKeyContractInstance(), 'persistent')
  return (await stellar.ask((s) => s.getLedgerEntries(key))).entries.length > 0
}

interface Positions {
  collateral: Record<string, bigint>
  liabilities: Record<string, bigint>
  supply: Record<string, bigint>
}
const any = (o?: Record<string, bigint>) => Object.values(o ?? {}).some((n) => n > 0n)

/** Money kept inside apps. Every contract the address signed for is asked, and every lending pool we know. */
async function readPlaces(
  stellar: Stellar,
  owner: string,
  used: string[],
  coins: ReadonlyMap<string, string>,
): Promise<Place[]> {
  const { makes, pools } = LENDING[stellar.network.id]
  const maybe = <T>(contract: string, name: string, args: xdr.ScVal[]) =>
    ask<T>(stellar, owner, call(contract, name, args)).catch((e) => {
      if (e instanceof Refused) return undefined
      throw e
    })
  const all = [...new Set([...pools, ...used])].filter((c) => !coins.has(c))
  const found = await each(all, async (contract): Promise<Place | undefined> => {
    const listed = pools.includes(contract)
    const p = await maybe<Positions>(contract, 'get_positions', [address(owner)])
    if (listed && !p && (await exists(stellar, contract))) throw new ReadError('busy', 'A pool didn’t answer')
    if (any(p?.liabilities) || any(p?.collateral) || any(p?.supply)) {
      // Any contract can claim we owe it. Only a real lending pool gets to stop this.
      const made = async () =>
        (await each([...makes], (m) => maybe<boolean>(m, 'is_pool', [address(contract)]))).includes(true)
      const real = listed || (await made())
      const name = real ? 'Blend' : await nameOf(stellar.network, contract)
      return { contract, ...(name && { name }), of: real && any(p?.liabilities) ? 'owes' : 'lent' }
    }
    if (listed || p) return undefined
    const amount = await maybe<unknown>(contract, 'balance', [address(owner)])
    if (typeof amount !== 'bigint' || amount <= 0n) return undefined
    const code = await codeOf(stellar, owner, contract)
    return { contract, ...(code && { code }), of: 'coin' }
  })
  return found.filter((p) => p !== undefined)
}

async function ask<T>(stellar: Stellar, who: string, tree: Tree): Promise<T> {
  const { result } = await dryRun(stellar, who, tree)
  return scValToNative(result?.retval ?? xdr.ScVal.scvVoid()) as T
}

const codeOf = (stellar: Stellar, owner: string, contract: string) =>
  ask<string>(stellar, owner, call(contract, 'symbol', [])).then(
    // Anyone can write anything here, so it's kept short and plain.
    (s) => (/^[\w.$-]{1,12}$/.test(String(s)) ? String(s) : undefined),
    () => undefined,
  )

const refuses = async (stellar: Stellar, owner: string, tree: Tree) => {
  try {
    const { minResourceFee } = await dryRun(stellar, owner, tree, [asOwner(tree)])
    return BigInt(minResourceFee) > DEAREST
  } catch (e) {
    if (e instanceof Refused) return true
    throw e
  }
}

/** Names for well-known addresses, from a public list. Only nicer words: without it, the address is shown. */
async function nameOf(network: Network, who: string): Promise<string | undefined> {
  if (network.id !== 'mainnet') return undefined
  try {
    const r = await get(`https://api.stellar.expert/explorer/directory/${who}`)
    return r.ok ? ((await r.json()) as { name?: string }).name : undefined
  } catch {
    return undefined
  }
}
