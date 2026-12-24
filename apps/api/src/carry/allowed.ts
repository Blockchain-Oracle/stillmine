/**
 * What our server will pay for. It reads every call itself, piece by piece, and knows only what's listed here.
 * It can't change what someone approved, but without this anyone could spend our fees on anything.
 */

import { Address, Keypair, StrKey, scValToNative, Transaction, xdr } from '@stellar/stellar-sdk'
import { type AccountState, coinContract, hex, readCall, type Tree } from '@stillmine/core/chain'
import { type Network, RENEWALS } from '@stillmine/core/config'
import type { Job } from '@stillmine/core/flow'

export class NotAllowed extends Error {}
const no = (why: string): never => {
  throw new NotAllowed(why)
}

export interface Known {
  guard: string
  owner: string
  kind: 'send' | 'protect' | 'renew' | 'save' | 'add-key' | 'remove-key'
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
  remove_key: 'remove-key',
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
): { lock: Transaction; renewals: { transaction: Transaction; hash: string }[] } {
  let lock: Transaction
  let renewals: { transaction: Transaction; hash: string }[]
  try {
    lock = new Transaction(p.lock, passphrase)
    renewals = p.renewals.map((r) => {
      const transaction = new Transaction(r, passphrase)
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
  if (new Set(renewals.map((r) => r.hash)).size !== RENEWALS) no('Not every renewal is there')
  for (const { transaction: t, hash } of renewals) {
    const [only, ...more] = t.operations
    if (t.source !== p.owner || !agreed.has(hash)) no('Its renewals don’t match')
    if (more.length || only?.type !== 'invokeHostFunction') return no('Not a renewal')
    const call = readCall(only.func)
    if (call.contract !== p.guard || call.function !== 'renew') no('Not a renewal')
  }
  return { lock, renewals }
}
