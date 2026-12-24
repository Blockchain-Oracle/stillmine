/**
 * What our server will pay for. It reads every call itself, piece by piece, and knows only what's listed here.
 * It can't change what someone approved, but without this anyone could spend our fees on anything.
 */

import { Address, Keypair, StrKey, scValToNative, Transaction, xdr } from '@stellar/stellar-sdk'
import {
  type AccountState,
  canSleep,
  coinContract,
  hex,
  LIMITS,
  mostFor,
  readCall,
  type Tree,
} from '@stillmine/core/chain'
import type { Paper, Parts } from '@stillmine/core/change/steps'
import { GUARD_CODES, MOST_COINS, type Network, PAPERS, RENEWALS } from '@stillmine/core/config'
import type { Job } from '@stillmine/core/flow'
import type { ChangePapers } from '@stillmine/core/server'

export class NotAllowed extends Error {}
const no = (why: string): never => {
  throw new NotAllowed(why)
}

export interface Known {
  guard: string
  owner: string
  kind: 'send' | 'protect' | 'renew' | 'save' | 'add-key' | 'keep-only'
  tree: Tree
  approvals: xdr.SorobanAuthorizationEntry[]
  until: number
  /** Coins on Stellar's own system it touches, so their refusals can be read. */
  coins: string[]
  /** How many coins it gives permission for. Each one makes it dearer. */
  gives: number
}

/** An approval as long as this is only made by mistake or to waste our time. A quantum-safe one is about 7,000. */
const LONGEST = 24_000
const MOST_CALLS = 4

interface Inner {
  contract: string
  function: string
  args: unknown[]
}

/** Paying someone: the guard moves the owner's own coins, and nothing else. */
function checkRun(args: unknown[], guard: string, owner: string): string[] {
  const [, coins, calls] = args as [unknown, unknown[], Inner[]]
  if (coins.length) no('This kind of action isn’t open yet')
  if (!calls.length || calls.length > MOST_CALLS) no('Too many steps')
  return calls.map((c) => {
    const [spender, from, to, amount] = c.args as [string, string, string, bigint]
    if (c.function !== 'transfer_from' || c.args.length !== 4) no('Not a payment')
    if (spender !== guard || from !== owner) no('Not this wallet’s money')
    if (!StrKey.isValidEd25519PublicKey(to) && !StrKey.isValidContract(to)) no('Not an address')
    if (typeof amount !== 'bigint' || amount <= 0n) no('Not an amount')
    return c.contract
  })
}

const KINDS: Record<string, Known['kind']> = {
  run: 'send',
  protect: 'protect',
  renew: 'renew',
  save: 'save',
  add_key: 'add-key',
  keep_only: 'keep-only',
}

/** `guardOf` answers only for guards running our own code. One that protects nobody yet has no owner. */
export async function known(
  job: Job,
  network: Network,
  newest: number,
  guardOf: (guard: string) => Promise<{ owner?: string } | undefined>,
): Promise<Known> {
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
  const kind = KINDS[tree.function] ?? no('We don’t know this action')
  const args = tree.args.map((a) => scValToNative(a) as unknown)
  const state = await guardOf(guard)
  if (!state) no('Not one of our wallets')
  // Before it protects anyone, a guard has no owner. The call names one, and that address has to approve it below.
  const owner = state?.owner ?? (kind === 'protect' ? String(args[0]) : no('It protects nobody yet'))
  if (kind === 'protect' && args[0] !== owner) no('Another address')

  // Permissions are the owner's to give. Everything else is for the guard's own keys.
  const needed = kind === 'renew' ? [owner] : kind === 'protect' ? [guard, owner] : [guard]
  let until = 0
  const by = new Set<string>()
  for (const a of approvals) {
    const c = a.credentials
    if (c.type !== 'sorobanCredentialsAddressV2') return no('An older kind of approval')
    const who = Address.fromScAddress(c.value.address).toString()
    if (!needed.includes(who)) no('Approved by someone else')
    by.add(who)
    until = Math.max(until, c.value.signatureExpirationLedger)
  }
  if (by.size !== needed.length) no('An approval is missing')
  if (newest && until > newest + 60) no('Approved for too long')
  if (job.proof.until !== until) no('Its end doesn’t match')
  const coins = kind === 'send' ? checkRun(args, guard, owner) : [coinContract('native', network.passphrase)]
  const grants = kind === 'protect' ? args[1] : kind === 'renew' ? args[0] : []
  const gives = (grants as unknown[]).length
  return { guard, owner, kind, tree, approvals, until, coins, gives }
}

/**
 * The transaction that switches an old key off, and the renewals it agrees to. We keep the renewals and pay for them
 * months later, so nothing is taken on trust: only the owner's own key, while it still works, can hand these in.
 */
export function readLock(
  p: { guard: string; owner: string; lock: string; renewals: string[] },
  account: AccountState,
  passphrase: string,
  apart: number,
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
  let off = false
  for (const o of lock.operations) {
    if (o.source && o.source !== p.owner) no('It touches another address')
    if (o.type === 'changeTrust') continue
    if (o.type !== 'setOptions') return no(`We don’t send ${o.type}`)
    if (o.signer && 'preAuthTx' in o.signer && o.signer.preAuthTx)
      agreed.add(hex(o.signer.preAuthTx as Uint8Array))
    if (o.masterWeight === 0) off = true
  }
  if (!off) no('It doesn’t switch the key off')
  checkRenewals(renewals, p, agreed, apart)
  return { lock, renewals }
}

/** The most a renewal may cost us: 2 XLM, 0.1 for each of 40 coins, and its place in a block. */
const MOST_RENEWAL = 70_000_000n
/** Taking one permission back costs under 0.001 XLM. The rest is its place in a block on the busiest day. */
const MOST_END = 2_000_000n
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

/** All of them, each with a day of its own. `apart`: the fewest blocks between two, or they'd all be due at once. */
function checkRenewals(
  list: Paper[],
  p: { guard: string; owner: string },
  agreed: ReadonlySet<string>,
  apart: number,
) {
  if (new Set(list.map((r) => r.hash)).size !== RENEWALS) no('Not every renewal is there')
  let before = -Infinity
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

/** A coin, permissions, and what a stranger was allowed to take, one step for each. */
export const MOST_MIDDLE = 24

/**
 * Everything a change is made of, checked on its own: every part fits the others, so what we send never leaves an
 * account open or without a way back in. Whether the account agreed to any of it is `agreedTo`, asked once.
 */
export function readChange(p: ChangePapers, owner: string, passphrase: string, apart: number): Parts {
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
  for (const step of middle) {
    const { transaction: t } = step
    // Whichever way in is used, its key has to have signed every step.
    if (!strong.every((k) => signed(t, k))) no('A step isn’t signed')
    const number = BigInt(t.sequence)
    if (number <= last || number >= BigInt(closing.transaction.sequence)) no('Its steps are out of order')
    last = number
    if (t.operations.every((o) => o.type === 'changeTrust' && !o.source)) continue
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
    if (joins.length > 1 || agreed.size || renewals.length || limits !== '0,0,0') no('Not a clean goodbye')
    return { ...shape, after: joins.map(raw), leaves: true }
  }
  if (limits !== LIMITS.join()) no('Its limits aren’t ours')
  if (releases.size) no('Only someone leaving takes everything back')
  checkRenewals(renewals, { guard: p.guard, owner }, agreed, apart)
  if (agreed.size !== PAPERS) no('It leaves no way back in')
  return { ...shape, after: [...agreed], leaves: false }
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
