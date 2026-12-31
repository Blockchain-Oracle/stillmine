/**
 * What our server will pay for. It reads every call itself, piece by piece, and knows only what's listed here.
 * It can't change what someone approved, but without this anyone could spend our fees on anything.
 */

import { createPublicKey, verify } from 'node:crypto'
import { Address, Keypair, StrKey, scValToNative, Transaction, xdr } from '@stellar/stellar-sdk'
import { outIn } from '@stillmine/core/across'
import {
  type AccountState,
  canSleep,
  coinContract,
  hex,
  homePaper,
  isItemId,
  KINDS_OF_PAPER,
  LIMITS,
  mostFor,
  paper,
  papersFor,
  readApproval,
  readCall,
  type Signed,
  type Tree,
  waysHome,
} from '@stillmine/core/chain'
import type { Paper, Parts } from '@stillmine/core/change/steps'
import {
  BLOCKS,
  BRIDGE,
  EXCHANGE,
  GUARD_CODES,
  LEND,
  LINK,
  MOST_COINS,
  minuteOf,
  type Network,
  NOETHER,
  PAPERS,
  POCKETS,
  RENEWALS,
  ROUNDS,
  THEIRS,
  USDC,
  VAULTS,
  ZENEX,
} from '@stillmine/core/config'
import { earnIn } from '@stillmine/core/earn'
import { type ByLink, type Job, keeps, type Onward, type Reason } from '@stillmine/core/flow'
import { betIn } from '@stillmine/core/rounds'
import type { ChangePapers } from '@stillmine/core/server'
import { tradeIn } from '@stillmine/core/trade'
import { ZENEX_OFF } from '../settings.ts'

export class NotAllowed extends Error {
  readonly code: Reason['code']
  constructor(why: string, code: Reason['code'] = 'not-allowed') {
    super(why)
    this.code = code
  }
}
const no = (why: string, code?: Reason['code']): never => {
  throw new NotAllowed(why, code)
}

/** For renewals. `newest`: Stellar's block now, or 0 for papers we took before, which were checked then. */
export interface When {
  apart: number
  newest: number
}

export interface Known {
  guard: string
  owner: string
  kind:
    | 'send'
    | 'swap'
    | 'earn'
    | 'bet'
    | 'trade'
    | 'out'
    | 'protect'
    | 'renew'
    | 'save'
    | 'add-key'
    | 'keep-only'
  tree: Tree
  approvals: xdr.SorobanAuthorizationEntry[]
  until: number
  /** Coins on Stellar's own system it touches, so their refusals can be read. */
  coins: string[]
  /** Who has the last word on something lent, when it's refused. */
  asks?: 'pool' | 'vault' | 'exchange'
  /** How many coins it gives permission for. Each one makes it dearer. */
  gives: number
}

/** An approval as long as this is only made by mistake or to waste our time. A quantum-safe one is about 7,000. */
const LONGEST = 24_000
/** A payment's call is under 1,000. We keep every one, so it can't be padded. */
const LONGEST_PAYMENT = 4_000
const MOST_CALLS = 4
/** A swap's call names every pool it goes through and the coins in each. The longest way we take is about 2,500. */
const LONGEST_SWAP = 6_000

interface Inner {
  contract: string
  function: string
  args: unknown[]
}

/** Paying someone: the guard moves the owner's own coins, and nothing else. */
function checkRun(args: unknown[], guard: string, owner: string, tree: Tree): string[] {
  const [, coins, calls] = args as [unknown, unknown[], Inner[]]
  if (coins.length) no('Not a payment')
  if (!calls.length || calls.length > MOST_CALLS) no('Too many steps')
  if (calls.some((_, i) => thingIn(tree, i))) return checkGift(calls, guard, owner)
  return calls.map((c) => {
    const [spender, from, to, amount] = c.args as [string, string, string, bigint]
    if (c.function !== 'transfer_from' || c.args.length !== 4) no('Not a payment')
    if (spender !== guard || from !== owner) no('Not this wallet’s money')
    if (!StrKey.isValidEd25519PublicKey(to) && !StrKey.isValidContract(to)) no('Not an address')
    if (typeof amount !== 'bigint' || amount <= 0n) no('Not an amount')
    return c.contract
  })
}

interface Named {
  coin: string
  take: bigint
  least: bigint
}
/** What somebody's own small contract for a trade is asked. Which address it has to be is checked with the rest. */
const POCKET = ['open', 'add', 'close', 'set']
/** A payment names no coins to take first or to bring back. What does goes to the exchange, the pool, a round, a market or the bridge. */
const kindOfRun = (args: unknown[], network: Network): Known['kind'] => {
  const [, coins, calls] = args as [unknown, unknown, Inner[] | undefined]
  const last = Array.isArray(calls) ? calls.at(-1) : undefined
  // Where a trade closes by itself can be changed without any money.
  const its = NOETHER[network.id]
  if (last && its && [its.market, its.router].includes(last.contract)) return 'trade'
  if (last && last.contract === ZENEX[network.id]?.market) return 'trade'
  if (last && POCKETS[network.id] && POCKET.includes(last.function)) return 'trade'
  if (!Array.isArray(coins) || !coins.length) return 'send'
  const vaults = Object.values(VAULTS[network.id] ?? {}).map((v) => v.at)
  if (last && [LEND[network.id].pool, ...vaults].includes(last.contract)) return 'earn'
  // Paid with another coin, the exchange comes first.
  if (last && last.contract === ROUNDS[network.id]?.at) return 'bet'
  return calls?.[1]?.contract === BRIDGE[network.id].takes ? 'out' : 'swap'
}

/** One coin for another, on the exchange we know. All of what's taken goes in, and the least holds in both places. */
function checkSwap(args: unknown[], guard: string, network: Network) {
  const [, coins, calls] = args as [unknown, Named[], Inner[]]
  const [give, get, ...others] = coins
  const [only, ...more] = calls
  if (!give || !get || others.length || !only || more.length) return no('Not a swap')
  const { router, pools } = EXCHANGE[network.id]
  // The other call names what comes out first, and then the most that goes in. What isn't needed of that comes back.
  const exactly = only.function === 'swap_chained_strict_receive'
  if (only.contract !== router || (only.function !== 'swap_chained' && !exactly))
    no('Not an exchange we know')
  const [who, way, from, one, other, ...rest] = only.args
  const [amount, least] = exactly ? [other, one] : [one, other]
  if (rest.length || who !== guard) no('Not for this wallet')
  if (!Array.isArray(way) || !way.length || way.length > Math.max(...pools)) no('Not a way we take')
  if (give.coin === get.coin || give.take <= 0n || give.least !== 0n || get.take !== 0n || get.least <= 0n)
    no('Not a swap')
  if (from !== give.coin || amount !== give.take || least !== get.least) no('Not what it says')
  // Each pool on the way says which coin comes out of it. The last one is what they asked for.
  const through = (way as unknown[]).map((pool) => (Array.isArray(pool) ? pool[2] : undefined))
  if (through.at(-1) !== get.coin || !through.every((c) => typeof c === 'string')) no('Not a way we take')
  return { coins: [give.coin, get.coin], through: through as string[] }
}

/** The thing that call names by its number. Nothing if it's an amount. */
function thingIn(tree: Tree, call: number): xdr.ScVal | undefined {
  const calls = tree.args[2]
  const one = calls?.type === 'scvVec' ? calls.value?.[call] : undefined
  const args = one?.type === 'scvMap' && one.value?.find((x) => scValToNative(x.key) === 'args')?.val
  const last = args && args.type === 'scvVec' ? args.value?.at(-1) : undefined
  return last && isItemId(last) ? last : undefined
}
/** The collectible an approved call hands over, and to whom. */
export function giftIn(call: string): { collection: string; id: string; to: string } | undefined {
  const tree = readCall(xdr.HostFunction.fromXdr(call, 'base64'))
  const thing = tree.function === 'run' ? thingIn(tree, 0) : undefined
  if (!thing) return undefined
  const [only] = scValToNative(tree.args[2] as xdr.ScVal) as Inner[]
  return only && { collection: only.contract, id: thing.toXdr('base64'), to: String(only.args.at(-2)) }
}

/** Handing over one collectible: the owner's with their permission, or one the guard has itself. */
function checkGift([only, ...more]: Inner[], guard: string, owner: string): string[] {
  if (!only || more.length) return no('One at a time')
  const [first, second, third] = only.args
  const theirs =
    only.function === 'transfer_from' && only.args.length === 4 && first === guard && second === owner
  const its = only.function === 'transfer' && only.args.length === 3 && first === guard
  if (!theirs && !its) no('Not this wallet’s own')
  const to = String(theirs ? third : second)
  if (!StrKey.isValidEd25519PublicKey(to) && !StrKey.isValidContract(to)) no('Not an address')
  return []
}

/** One of node's own keys checks sixty signatures in the time the library takes for one. */
const nodeKey = (address: string) =>
  createPublicKey({
    key: Buffer.concat([
      Buffer.from('302a300506032b6570032100', 'hex'),
      StrKey.decodeEd25519PublicKey(address),
    ]),
    format: 'der',
    type: 'spki',
  })

interface Filling {
  guard: string
  owner: string
  network: Network
  newest: number
  until: number
}

/** Opens a one-time address, makes room for the coin and hands it the money, in that order and nothing else. */
function checkFills(
  args: unknown[],
  { guard, owner, network }: Filling,
  o: Pick<Onward, 'helper' | 'coin' | 'amount'> & { until?: number },
): string[] {
  const { helper } = o
  if (!StrKey.isValidEd25519PublicKey(helper) || helper === owner) no('Not a one-time address')
  const native = coinContract('native', network.passphrase)
  const coin = coinContract(o.coin, network.passphrase)
  const [, coins, calls] = args as [unknown, unknown[], Inner[]]
  const room = o.coin !== 'native'
  if (coins.length || calls.length !== (room ? 3 : 2)) no('Not a payment through a one-time address')
  const [first, money] = [calls[0] as Inner, calls.at(-1) as Inner]
  const moves = (c: Inner, of: string, units: bigint) =>
    c.contract === of &&
    c.function === 'transfer_from' &&
    c.args.length === 4 &&
    c.args[0] === guard &&
    c.args[1] === owner &&
    c.args[2] === helper &&
    c.args[3] === units
  if (!/^[1-9]\d{0,18}$/.test(o.amount)) no('Not an amount')
  if (!moves(first, native, keeps(o.coin, o.until)) || !moves(money, coin, BigInt(o.amount)))
    no('Not what it says')
  const line = calls[1] as Inner
  if (room && (line.contract !== coin || line.function !== 'trust' || line.args.join() !== helper))
    no('Not what it says')
  return [native, coin]
}

/** Every paper is written here again, and only its signature is taken from them. */
function checkSigned(helper: string, signed: string[] | undefined, papers: Transaction[]) {
  if (signed?.length !== papers.length) no('Not every paper is there')
  const key = nodeKey(helper)
  papers.forEach((t, i) => {
    if (!verify(null, t.hash(), key, Buffer.from(signed?.[i] ?? '', 'base64'))) no('A paper isn’t signed')
  })
}

/** Paying an exchange: it goes on from there by papers signed ahead. */
function checkOnward(args: unknown[], p: Filling, o: Onward): string[] {
  const { owner, network, newest, until } = p
  if (!StrKey.isValidEd25519PublicKey(o.to) && !StrKey.isValidMed25519PublicKey(o.to)) no('Not an address')
  const coins = checkFills(args, p, o)
  // Whichever block it lands in, there has to be a paper that works right after.
  if ((papersFor('finish', o.from).at(-1) ?? 0) < until || (newest && o.from > newest + 2))
    no('Its papers are for other blocks')
  for (const does of KINDS_OF_PAPER(o.coin)) {
    const all = papersFor(does, o.from).map((n) => paper({ ...o, owner }, does, n, network.passphrase))
    checkSigned(o.helper, o.papers[does], all)
  }
  return coins
}

/** In minutes. Theirs may be a little behind or ahead of ours. */
const SLACK = 60
/** Money by link: it waits there, and these only bring it home. */
function checkLink(args: unknown[], p: Filling, l: ByLink): string[] {
  const { owner, network, newest, until } = p
  // It's in the bit of XLM too, so a number that isn't one would already be another amount.
  if (!Number.isSafeInteger(l.until) || l.until < 1 || l.until >= LINK.most) no('Not a date')
  const coins = checkFills(args, p, l)
  if (l.from + BLOCKS.approval + 2 <= until || (newest && l.from > newest + 2))
    no('Its papers are for other blocks')
  if (newest) {
    const left = l.until - minuteOf(Date.now())
    if (left < LINK.shortest - 1 || left > LINK.longest + SLACK) no('Not a date we keep')
  }
  for (const way of waysHome(l.coin)) {
    const all = Array.from({ length: LINK.papers }, (_, i) =>
      homePaper({ ...l, owner }, way, i, network.passphrase),
    )
    checkSigned(l.helper, l.papers[way], all)
  }
  return coins
}

const KINDS: Record<string, Known['kind']> = {
  run: 'send',
  protect: 'protect',
  renew: 'renew',
  save: 'save',
  add_key: 'add-key',
  keep_only: 'keep-only',
}

/** The call itself, in the same bytes an approval holds it in. */
const callIn = (call: string) => {
  const f = xdr.HostFunction.fromXdr(call, 'base64')
  return f.type === 'hostFunctionTypeInvokeContract' ? f.value.toXdr('base64') : no('Not a call')
}

/** What we need to know about a guard before we do anything for it. */
export interface Guards {
  /** Only for guards running our own code. One that protects nobody yet has no owner. */
  of(guard: string): Promise<{ owner?: string } | undefined>
  /** Whether that key may approve for it. */
  holds(guard: string, key: string): Promise<boolean>
  /** Whether an address's own key still works. */
  open(owner: string): Promise<boolean>
  /** Whether a contract is a coin on Stellar's own system. Anything else is a stranger's code, and we'd pay for it. */
  coin(contract: string): Promise<boolean>
}

/**
 * An approval says who it's by, and anyone can write that. So its signature is checked before anything else is asked:
 * otherwise a stranger could use up somebody's day in their name, and nothing of theirs would go out.
 */
export async function known(job: Job, network: Network, newest: number, guards: Guards): Promise<Known> {
  if (!/^[0-9a-f]{32}$/.test(job.id)) no('Not an action number')
  if (job.call.length > LONGEST * 2 || job.approvals.some((a) => a.length > LONGEST)) no('Too long')
  if (!job.approvals.length || job.approvals.length > 2) no('One or two approvals')
  let tree: Tree
  let approvals: xdr.SorobanAuthorizationEntry[]
  try {
    tree = readCall(xdr.HostFunction.fromXdr(job.call, 'base64'))
    approvals = job.approvals.map((a) => xdr.SorobanAuthorizationEntry.fromXdr(a, 'base64'))
  } catch {
    return no('Can’t be read')
  }
  const guard = tree.contract
  const args = tree.args.map((a) => scValToNative(a) as unknown)
  const named = KINDS[tree.function] ?? no('We don’t know this action')
  const kind = named === 'send' ? kindOfRun(args, network) : named
  const signed = approvals.map((a) => readApproval(a, network.passphrase) ?? no('Not signed'))
  const [{ until }] = signed as [Signed, ...Signed[]]
  if (newest && until < newest) no('Its time is over', 'too-old')
  // They're made together. One that ends at another time was copied from somewhere.
  if (signed.some((s) => s.until !== until)) no('They don’t belong together')
  // Old approvals are public, so the one that counts has to be for this very call, wherever it stands in the list. A
  // guard's own keys approve everything but its permissions, which are the owner's to give.
  const main = kind === 'renew' ? signed[0] : signed.find((s) => s.by === tree.contract)
  if (!main) return no('An approval is missing')
  if (main.call !== callIn(job.call)) no('Signed for something else')
  const runs = ['send', 'swap', 'earn', 'bet', 'trade', 'out'].includes(kind)
  const said = runs ? (args[0] as Record<string, unknown>) : undefined
  if (said && Object.keys(said).sort().join() !== 'made,random') no('Not an action number')
  const number = said ? hex(said.random as Uint8Array) : main.number
  if (number !== job.id) no('Its number doesn’t match')
  if (
    said &&
    job.call.length > (['swap', 'earn', 'bet', 'trade'].includes(kind) ? LONGEST_SWAP : LONGEST_PAYMENT)
  )
    no('Too long')
  const by = new Map(signed.map((s) => [s.by, s.key]))
  const state = await guards.of(guard)
  if (!state) no('Not one of our wallets')
  // Before it protects anyone, a guard has no owner. The call names one, and that address has to approve it below.
  const owner = state?.owner ?? (kind === 'protect' ? String(args[0]) : no('It protects nobody yet'))
  if (kind === 'protect' && args[0] !== owner) no('Another address')

  const [o, l] = [job.onward, job.link]
  const helped = o ?? l
  if (o && l) no('One or the other')
  if (helped && kind !== 'send') no('Only a payment goes on')
  // Permissions are the owner's to give. Everything else is for the guard's own keys. A one-time address that gets a
  // coin has to make room for it.
  const needed =
    kind === 'renew'
      ? [owner]
      : kind === 'protect'
        ? [guard, owner]
        : helped && helped.coin !== 'native'
          ? [guard, helped.helper]
          : [guard]
  if (![...by.keys()].every((who) => needed.includes(who))) no('Approved by someone else')
  if (by.size !== needed.length || signed.length !== needed.length) no('An approval is missing')
  // An address signed with its own key, or it would have been refused above. A guard's keys are for the guard to say.
  const key = by.get(guard)
  if (key && !(await guards.holds(guard, key))) no('Not a key of this wallet', 'key-removed')
  // Once a wallet is made, its old key is off. Whoever has it can still sign, and must not use up the wallet's day.
  if (kind === 'renew' && !(await guards.open(owner))) no('That key is switched off')
  if (newest && until > newest + 60) no('Approved for too long')
  if (job.proof.until !== until) no('Its end doesn’t match')
  const filling = { guard, owner, network, newest, until }
  const swap = kind === 'swap' ? checkSwap(args, guard, network) : undefined
  // Written here again from what it says, so it can't hold anything we don't know.
  const pool = kind === 'earn' ? (earnIn(network, tree) ?? no('Not something the pool does')) : undefined
  const bet = kind === 'bet' ? (betIn(network, owner, tree) ?? no('Not a bet on a round')) : undefined
  const trade = kind === 'trade' ? (tradeIn(network, owner, tree) ?? no('Not a trade we know')) : undefined
  if (ZENEX_OFF && trade?.what.by === 'zenex' && (trade.what.does === 'open' || trade.what.does === 'add'))
    no('Nothing new goes in there now', 'market-paused')
  const out =
    kind === 'out'
      ? outIn(network, tree)
        ? [coinContract(USDC[network.id], network.passphrase)]
        : no('Not a way to another network')
      : undefined
  const coins = o
    ? checkOnward(args, filling, o)
    : l
      ? checkLink(args, filling, l)
      : kind === 'send'
        ? checkRun(args, guard, owner, tree)
        : (swap?.coins ??
          pool?.contracts ??
          bet?.contracts ??
          trade?.contracts ??
          out ?? [coinContract('native', network.passphrase)])
  if (runs && !helped) for (const c of new Set(coins)) if (!(await guards.coin(c))) no('Not a coin')
  // Their coins are fine, but the way between them goes through somebody's own code.
  const through = swap?.through ?? pool?.through ?? bet?.through ?? trade?.through ?? []
  if (!(await Promise.all(through.map((c) => guards.coin(c)))).every(Boolean))
    no('Not a way we take', 'no-route')
  // Each one makes it dearer, and a contract that isn't a coin could make us pay for whatever it likes to do.
  const grants = (kind === 'protect' ? args[1] : kind === 'renew' ? args[0] : []) as [string, string][]
  const gives = grants.length
  if (gives > MOST_COINS) no('Too many coins')
  if (grants.some(([is]) => is !== 'Coin')) no('Not a coin')
  if (!(await Promise.all(grants.map(([, c]) => guards.coin(c)))).every(Boolean)) no('Not a coin')
  const asks = !pool ? undefined : pool.what.vault ? 'vault' : pool.what.pays ? 'exchange' : 'pool'
  return { guard, owner, kind, tree, approvals, until, coins, gives, ...(asks && { asks }) }
}

/** What an address's own wallet said yes to. */
export interface Allowed {
  transaction: Transaction
  owner: string
  kind: 'protect' | 'renew'
  /** The call, the way an action holds it. */
  call: string
  gives: number
}

/**
 * The same first yes, from someone whose old key stays in their own wallet. Every wallet can sign a whole transaction,
 * and not every one can sign an approval by itself. So the address sends it, and we only pay the fee.
 */
export async function readAllow(
  p: { guard: string; allow: string },
  network: Network,
  newest: number,
  guards: Guards,
): Promise<Allowed> {
  let t: Transaction
  let tree: Tree
  let auth: xdr.SorobanAuthorizationEntry[]
  let call: string
  try {
    t = new Transaction(p.allow, network.passphrase)
    const [only, ...more] = t.operations
    if (more.length || only?.type !== 'invokeHostFunction' || only.source) return no('Not a permission')
    tree = readCall(only.func)
    auth = only.auth ?? []
    call = only.func.toXdr('base64')
  } catch (e) {
    if (e instanceof NotAllowed) throw e
    return no('Can’t be read')
  }
  const kind =
    tree.function === 'protect' || tree.function === 'renew' ? tree.function : no('Not a permission')
  if (tree.contract !== p.guard) no('For another wallet')
  if (!StrKey.isValidEd25519PublicKey(t.source)) no('Not an address')
  const signer = Keypair.fromPublicKey(t.source)
  const its =
    t.signatures.length === 1 && signer.verify(t.hash(), t.signatures[0]?.signature.toBytes() as Uint8Array)
  if (!its) no('Not signed by this address')
  // It has to end, or it could be sent long after they changed their mind.
  const ends = Number(t.timeBounds?.maxTime ?? 0)
  if (!ends || ends > Date.now() / 1000 + THEIRS.seconds * 2) no('It never ends')

  const args = tree.args.map((a) => scValToNative(a) as unknown)
  const state = (await guards.of(p.guard)) ?? no('Not one of our wallets')
  const owner = state.owner ?? (kind === 'protect' ? String(args[0]) : no('It protects nobody yet'))
  if (t.source !== owner || (kind === 'protect' && args[0] !== owner)) no('Another address')
  if (!(await guards.open(owner))) no('That key is switched off')

  // The address's own yes is the transaction. A new guard's key agrees as well, to this very call.
  const byKey = auth.filter((a) => a.credentials.type !== 'sorobanCredentialsSourceAccount')
  if (auth.length - byKey.length !== 1) no('An approval is missing')
  if (byKey.length !== (kind === 'protect' ? 1 : 0)) no('An approval is missing')
  for (const a of byKey) {
    const s = readApproval(a, network.passphrase) ?? no('Not signed')
    if (s.by !== p.guard || s.call !== callIn(call)) no('Signed for something else')
    if (newest && (s.until < newest || s.until > newest + THEIRS.blocks * 2)) no('Approved for too long')
    if (!(await guards.holds(p.guard, s.key))) no('Not a key of this wallet', 'key-removed')
  }
  const grants = (kind === 'protect' ? args[1] : args[0]) as [string, string][]
  if (grants.length > MOST_COINS) no('Too many coins')
  if (grants.some(([is]) => is !== 'Coin')) no('Not a coin')
  const coins = grants.map(([, c]) => c)
  // Each one lets it cost more, so none may be there twice.
  if (new Set(coins).size !== coins.length) no('The same coin twice')
  if (!(await Promise.all(coins.map(guards.coin))).every(Boolean)) no('Not a coin')
  // They wrote down themselves what it touches, and we'd pay for every bit of that.
  ownThings(t, { guard: p.guard, owner, coins })
  price(t)
  return { transaction: t, owner, kind, call, gives: grants.length }
}

/** The most one step of putting an address in order may cost us: a coin's first contract is the dear one. */
const MOST_TIDY = 5_000_000n
/**
 * What puts an address in order before its old key goes off, signed by that key. It only ends things and picks up what's
 * its own, so nothing it does can cost its owner money, and we pay for no other errand.
 */
export async function readTidy(
  p: { guard: string; tidy: string },
  passphrase: string,
  guards: Pick<Guards, 'of' | 'open'>,
): Promise<Transaction> {
  let t: Transaction
  try {
    t = new Transaction(p.tidy, passphrase)
  } catch {
    return no('Can’t be read')
  }
  if (!StrKey.isValidEd25519PublicKey(t.source)) no('Not an address')
  const its = Keypair.fromPublicKey(t.source)
  if (!t.signatures.some((s) => its.verify(t.hash(), s.signature.toBytes()))) no('Not signed by this address')
  const ends = Number(t.timeBounds?.maxTime ?? 0)
  if (!ends || ends > Date.now() / 1000 + THEIRS.seconds * 2) no('It never ends')
  const state = (await guards.of(p.guard)) ?? no('Not one of our wallets')
  if (state.owner && state.owner !== t.source) no('Another address')
  if (!t.operations.length || t.operations.some((o) => o.source)) no('It touches another address')
  const [only, ...more] = t.operations
  if (only?.type === 'invokeHostFunction') {
    const own = (only.auth ?? []).every((a) => a.credentials.type === 'sorobanCredentialsSourceAccount')
    if (more.length || !own || !(makesCoin(only.func) || takesOne(only.func, t.source))) no('Not tidying up')
    if (price(t) > MOST_TIDY) no('Costs too much')
  } else {
    for (const o of t.operations)
      if (
        o.type !== 'claimClaimableBalance' &&
        o.type !== 'liquidityPoolWithdraw' &&
        !(o.type === 'manageSellOffer' && Number(o.amount) === 0 && o.offerId !== '0') &&
        !(o.type === 'changeTrust' && Number(o.limit) === 0)
      )
        no(`We don’t send ${o.type}`)
  }
  if (!(await guards.open(t.source))) no('That key is switched off')
  return t
}
/** A coin's own contract, which anybody may make. */
const makesCoin = (f: xdr.HostFunction) =>
  f.type === 'hostFunctionTypeCreateContract' && f.value.executable.type === 'contractExecutableStellarAsset'
/** One permission of theirs, down to nothing. */
function takesOne(f: xdr.HostFunction, owner: string): boolean {
  if (f.type !== 'hostFunctionTypeInvokeContract') return false
  const { function: name, args } = readCall(f)
  const [from, to, what, ...rest] = args.map((a) => scValToNative(a) as unknown)
  if (from !== owner || typeof to !== 'string') return false
  // An amount of nothing, or one collectible until no block at all.
  if (name === 'approve') return rest.length === 1 && (what === 0n || rest[0] === 0)
  return name === 'approve_for_all' && !rest.length && what === 0
}

/**
 * The transaction that switches an old key off, and the renewals it agrees to. We keep the renewals and pay for them
 * months later, so nothing is taken on trust: only the owner's own key, while it still works, can hand these in.
 */
export function readLock(
  p: { guard: string; owner: string; lock: string; renewals: string[] },
  account: AccountState,
  passphrase: string,
  { apart, newest }: When,
): { lock: Transaction; renewals: { transaction: Transaction; hash: string }[] } {
  let lock: Transaction
  let renewals: { transaction: Transaction; hash: string }[]
  try {
    lock = new Transaction(p.lock, passphrase)
    renewals = p.renewals.map((r) => {
      const transaction = unsigned(new Transaction(r, passphrase))
      return { transaction, hash: hex(transaction.hash()) }
    })
  } catch {
    return no('Can’t be read')
  }
  if (account.oldKey === 0) no('Its old key is already off')
  if (lock.source !== p.owner) no('Not a lock for this wallet')
  const owner = Keypair.fromPublicKey(p.owner)
  if (!lock.signatures.some((s) => owner.verify(lock.hash(), s.signature.toBytes())))
    no('Not signed by this address')

  const agreed = new Set<string>()
  const still = new Set(account.signers.flatMap((s) => (s.kind === 'key' && s.weight > 0 ? [s.id] : [])))
  let off = false
  for (const o of lock.operations) {
    if (o.source && o.source !== p.owner) no('It touches another address')
    if (o.type === 'changeTrust') continue
    if (o.type !== 'setOptions') return no(`We don’t send ${o.type}`)
    if (o.signer && 'preAuthTx' in o.signer && o.signer.preAuthTx)
      agreed.add(hex(o.signer.preAuthTx as Uint8Array))
    else if (o.signer && 'ed25519PublicKey' in o.signer && Number(o.signer.weight) === 0)
      still.delete(hex(StrKey.decodeEd25519PublicKey(String(o.signer.ed25519PublicKey))))
    else if (o.signer && Number(o.signer.weight) > 0) no('It lets somebody else in')
    if (o.masterWeight === 0) off = true
    else if (o.masterWeight !== undefined) no('It switches the key on again')
  }
  if (!off) no('It doesn’t switch the key off')
  if (still.size) no('Another key would still work')
  // Its permissions are new, so nothing has to be renewed for months.
  checkRenewals(renewals, p, agreed, { apart, soonest: newest + apart })
  return { lock, renewals }
}

/** The most a renewal may cost us: 2 XLM, 0.1 for each of 40 coins, and its place in a block. */
const MOST_RENEWAL = 70_000_000n
/** Taking one permission back costs under 0.001 XLM. The rest is its place in a block on the busiest day. */
const MOST_END = 2_000_000n
/** Letting the guard send from one collection. It's a stranger's code, so it may not cost what it likes. */
const MOST_COLLECTION = 5_000_000n
const price = (t: Transaction) => mostFor(t) ?? no('It can’t be paid for')
/** Stellar refuses a renewal somebody signed, and its hash doesn't show it. Nobody has to sign one. */
const unsigned = (t: Transaction) => {
  t.signatures.splice(0)
  return t
}

/** The guard's own permissions, given again. Nothing else ever waits here for months. Says for which coins. */
function onlyPermits(t: Transaction, p: { guard: string; owner: string }): string[] {
  const [only, ...more] = t.operations
  if (t.source !== p.owner) no('Another address')
  if (more.length || only?.type !== 'invokeHostFunction' || only.source) return no('Not a renewal')
  const call = readCall(only.func)
  if (call.contract !== p.guard || call.function !== 'renew') no('Not a renewal')
  if (price(t) > MOST_RENEWAL) no('Costs too much')
  const coins = (scValToNative(call.args[0] as xdr.ScVal) as [string, string][]).map(([, of]) => of)
  return coins.length > MOST_COINS ? no('Too many coins') : coins
}

/** Months from now we wake whatever a renewal says it touches, and pay for it. So it may only name its own things. */
function ownThings(t: Transaction, p: { guard: string; owner: string; coins: string[] }) {
  const contract = (a: xdr.ScAddress) => Address.fromScAddress(a).toString()
  const account = (a: xdr.AccountId) => StrKey.encodeEd25519PublicKey(a.value.toBytes())
  const fine = (k: xdr.LedgerKey) => {
    if (k.type === 'contractCode') return GUARD_CODES.includes(hex(k.value.hash.toBytes()))
    if (k.type === 'contractData') {
      const of = contract(k.value.contract)
      // A coin keeps its permissions under other names, but those end by themselves and are never woken.
      return of === p.guard || (p.coins.includes(of) && (!canSleep(k) || isInstance(k.value.key)))
    }
    return (k.type === 'account' || k.type === 'trustline') && account(k.value.accountId) === p.owner
  }
  const { ext } = (t.toEnvelope().value as { tx: xdr.Transaction }).tx
  if (ext.type !== 'sorobanData') return no('Not a renewal')
  const { readOnly, readWrite } = ext.value.resources.footprint
  if (![...readOnly, ...readWrite].every(fine)) no('It touches something else')
}
const isInstance = (key: xdr.ScVal) => key.type === 'scvLedgerKeyContractInstance'

/**
 * All of them, each with a day of its own. `apart`: the fewest blocks between two, or they'd all be due at once.
 * `soonest`: the first block the first of them may wait for.
 */
function checkRenewals(
  list: Paper[],
  p: { guard: string; owner: string },
  agreed: ReadonlySet<string>,
  { apart, soonest }: { apart: number; soonest: number },
) {
  if (new Set(list.map((r) => r.hash)).size !== RENEWALS) no('Not every renewal is there')
  let before = soonest - apart
  for (const { transaction: t, hash } of list) {
    if (!agreed.has(hash)) no('Its renewals don’t match')
    ownThings(t, { ...p, coins: onlyPermits(t, p) })
    const from = Number(t.ledgerBounds?.minLedger ?? 0)
    if (!from || from - before < apart) no('Its renewals come too soon')
    before = from
  }
}

/**
 * A step that only takes something back. `coins`: from our guard, all at once, when someone leaves. Without them it
 * ends what one other address was allowed.
 */
function takesBack(t: Transaction, p: { guard: string; owner: string }): { coins?: string[] } | undefined {
  const [only, ...more] = t.operations
  if (more.length || only?.type !== 'invokeHostFunction' || only.source || price(t) > MOST_RENEWAL)
    return undefined
  const call = readCall(only.func)
  const args = call.args.map((a) => scValToNative(a) as unknown)
  if (call.contract === p.guard && call.function === 'release')
    return {
      coins: (args[0] as [string, string][]).map(([kind, c]) => (kind === 'Coin' ? c : no('Not a coin'))),
    }
  // Ending one permission is a small thing.
  if (args[0] !== p.owner || price(t) > MOST_END) return undefined
  const ends =
    (call.function === 'approve' && args.length === 4 && args[2] === 0n) ||
    (call.function === 'approve_for_all' && args.length === 3 && args[2] === 0)
  return ends ? {} : undefined
}

/** A step that lets our own guard, and nobody else, send from one collection. */
function givesCollection(t: Transaction, p: { guard: string; owner: string }): boolean {
  const [only, ...more] = t.operations
  if (more.length || only?.type !== 'invokeHostFunction' || only.source || price(t) > MOST_COLLECTION)
    return false
  const call = readCall(only.func)
  const args = call.args.map((a) => scValToNative(a) as unknown)
  return (
    call.function === 'approve_for_all' &&
    args.length === 3 &&
    args[0] === p.owner &&
    args[1] === p.guard &&
    Number(args[2]) > 0
  )
}

/** A coin, permissions, and what a stranger was allowed to take, one step for each. */
export const MOST_MIDDLE = 24

/**
 * Everything a change is made of, checked on its own: every part fits the others, so what we send never leaves an
 * account open or without a way back in. Whether the account agreed to any of it is `agreedTo`, asked once.
 */
export function readChange(
  p: ChangePapers,
  owner: string,
  passphrase: string,
  { apart, newest }: When,
): Parts {
  const read = (envelope: string): Paper => {
    const transaction = new Transaction(envelope, passphrase)
    return { transaction, hash: hex(transaction.hash()) }
  }
  let all: Pick<Parts, 'opening' | 'spare' | 'middle' | 'closing' | 'renewals'>
  try {
    all = {
      ...(p.opening && { opening: read(p.opening) }),
      ...(p.spare && { spare: read(p.spare) }),
      middle: p.middle.map(read),
      closing: read(p.closing),
      renewals: p.renewals.map(read).map((r) => ({ ...r, transaction: unsigned(r.transaction) })),
    }
  } catch {
    return no('Can’t be read')
  }
  const { opening, spare, middle, closing, renewals } = all
  for (const { transaction: t } of [opening, spare, closing, ...middle, ...renewals].filter((x) => !!x))
    if (t.source !== owner) no('Another address')

  const agreed = new Set<string>()
  const joins: string[] = []
  const leaves: string[] = []
  let limits: string | undefined
  for (const o of closing.transaction.operations) {
    if (o.type !== 'setOptions' || o.source) return no('Not a closing')
    if (!o.signer) {
      if (o.masterWeight !== 0) no('It would leave the old key on')
      limits = [o.lowThreshold, o.medThreshold, o.highThreshold].join()
      continue
    }
    const weight = Number(o.signer.weight)
    if ('preAuthTx' in o.signer && o.signer.preAuthTx) {
      const id = hex(o.signer.preAuthTx as Uint8Array)
      if (weight > 0) agreed.add(id)
      else agreed.delete(id)
    } else if ('ed25519PublicKey' in o.signer && o.signer.ed25519PublicKey) {
      const key = String(o.signer.ed25519PublicKey)
      if (weight > 0) joins.push(key)
      else leaves.push(key)
    } else if (weight > 0) return no('Not a closing')
  }
  const signed = (t: Transaction, key: string) =>
    t.signatures.some((s) => Keypair.fromPublicKey(key).verify(t.hash(), s.signature.toBytes()))
  // The keys that can end it are the ones that signed it, one for each way in. They take themselves off.
  const strong = leaves.filter((k) => signed(closing.transaction, k))
  if (!strong.length || strong.some((k) => joins.includes(k))) no('It would stay open')

  for (const way of [opening, spare]) {
    if (!way) continue
    const keys = way.transaction.operations.map((o) => {
      const s = o.type === 'setOptions' && !o.source && o.masterWeight === undefined ? o.signer : undefined
      return s && 'ed25519PublicKey' in s && s.ed25519PublicKey
        ? String(s.ed25519PublicKey)
        : no('Not a way in')
    })
    // Every key it lets in has to leave again.
    if (!keys.some((k) => strong.includes(k)) || !keys.every((k) => leaves.includes(k))) no('Another way in')
  }

  if (middle.length > MOST_MIDDLE) no('Too many steps')
  let last = 0n
  const releases = new Set<string>()
  let gives = 0
  let collections = 0
  let visit: string | undefined
  for (const step of middle) {
    const { transaction: t } = step
    // Whichever way in is used, its key has to have signed every step.
    if (!strong.every((k) => signed(t, k))) no('A step isn’t signed')
    const number = BigInt(t.sequence)
    if (number <= last || number >= BigInt(closing.transaction.sequence)) no('Its steps are out of order')
    last = number
    if (t.operations.every((o) => o.type === 'changeTrust' && !o.source)) continue
    const weak = weakKey(t)
    if (weak) {
      // It has to be too weak to stay, and gone when the address closes.
      if (visit || strong.includes(weak) || !leaves.includes(weak)) no('Another way in')
      visit = weak
      continue
    }
    if (givesCollection(t, { guard: p.guard, owner })) {
      if (++collections > 1) no('One collection at a time')
      continue
    }
    const back = takesBack(t, { guard: p.guard, owner })
    if (!back) onlyPermits(t, { guard: p.guard, owner })
    // Once is enough, and each one may be dear.
    if (!back && ++gives > 1) no('It gives permission twice')
    if (back?.coins) step.releases = true
    for (const c of back?.coins ?? []) releases.add(c)
  }

  const raw = (g: string) => hex(StrKey.decodeEd25519PublicKey(g))
  const shape = { id: closing.hash, ...all, strong: strong.map(raw), releases: [...releases] }
  // Someone leaving: one normal key takes over, and nothing waits anymore.
  if (joins.length) {
    if (visit || joins.length > 1 || agreed.size || renewals.length || limits !== '0,0,0')
      no('Not a clean goodbye')
    return { ...shape, after: joins.map(raw), leaves: true }
  }
  if (limits !== LIMITS.join()) no('Its limits aren’t ours')
  if (releases.size) no('Only someone leaving takes everything back')
  // One permission may be about to end, or gone. Then the first is due at once.
  checkRenewals(renewals, { guard: p.guard, owner }, agreed, { apart, soonest: newest - apart })
  if (agreed.size !== PAPERS) no('It leaves no way back in')
  return { ...shape, after: [...agreed], leaves: false, ...(visit && { visit: raw(visit) }) }
}

/** The key a step lets in to sign for another site. Only the kind that can't change the address. */
function weakKey(t: Transaction): string | undefined {
  const [o, ...more] = t.operations
  if (o?.type !== 'setOptions' || o.source || more.length) return undefined
  const { type, signer, ...rest } = o
  const only = Object.values(rest).every((v) => v === undefined)
  return only && signer && 'ed25519PublicKey' in signer && Number(signer.weight) === LIMITS[0]
    ? String(signer.ed25519PublicKey)
    : undefined
}

/** What a change costs us at most, all its steps together. The renewals are paid for months later, one at a time. */
export const costOf = (p: Parts) =>
  [p.opening ?? p.spare, ...p.middle, p.closing].reduce((sum, x) => sum + (x ? price(x.transaction) : 0n), 0n)

/**
 * Only someone who could open this wallet's safe can have written the papers: the way in is one the account itself
 * agreed to, and the key it lets in signed all the rest. An account left open shows that key already.
 */
export function agreedTo(read: Parts, account: AccountState) {
  const has = (id: string) => account.signers.some((s) => s.id === id && s.weight > 0)
  if (![...read.strong, read.opening?.hash, read.spare?.hash].some((id) => id && has(id)))
    no('This account didn’t agree to that')
}

/** Where each call that stores a safe keeps it. */
const SAFE_AT: Record<string, number> = { protect: 3, save: 1, 'keep-only': 2 }
export function safeIn(kind: string, call: string): xdr.ScVal | undefined {
  return readCall(xdr.HostFunction.fromXdr(call, 'base64')).args[SAFE_AT[kind] ?? -1]
}
