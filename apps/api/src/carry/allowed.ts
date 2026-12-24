/**
 * What our server will pay for. It reads every call itself, piece by piece, and knows only what's listed here.
 * It can't change what someone approved, but without this anyone could spend our fees on anything.
 */

import { Address, StrKey, scValToNative, xdr } from '@stellar/stellar-sdk'
import { coinContract, readCall, type Tree } from '@stillmine/core/chain'
import type { Network } from '@stillmine/core/config'
import type { Job } from '@stillmine/core/flow'

export class NotAllowed extends Error {}
const no = (why: string): never => {
  throw new NotAllowed(why)
}

export interface Known {
  guard: string
  owner: string
  kind: 'send' | 'protect' | 'save' | 'add-key' | 'remove-key'
  tree: Tree
  approvals: xdr.SorobanAuthorizationEntry[]
  until: number
  /** Coins on Stellar's own system it touches, so their refusals can be read. */
  coins: string[]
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
  save: 'save',
  add_key: 'add-key',
  remove_key: 'remove-key',
}

/** `ownerOf` answers only for guards our own factory made. */
export async function known(
  job: Job,
  network: Network,
  newest: number,
  ownerOf: (guard: string) => Promise<string | undefined>,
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
  // Before it's protected, a guard has no owner of its own. The call names the address it's about to protect.
  const saved = await ownerOf(guard)
  if (!saved) no('Not one of our wallets')
  const owner = saved as string
  if (kind === 'protect' && args[0] !== owner) no('Another address')

  let until = 0
  for (const a of approvals) {
    const c = a.credentials
    if (c.type !== 'sorobanCredentialsAddressV2') return no('An older kind of approval')
    const by = Address.fromScAddress(c.value.address).toString()
    if (by !== guard && !(kind === 'protect' && by === owner)) no('Approved by someone else')
    until = Math.max(until, c.value.signatureExpirationLedger)
  }
  if (newest && until > newest + 60) no('Approved for too long')
  if (job.proof.until !== until) no('Its end doesn’t match')
  const coins = kind === 'send' ? checkRun(args, guard, owner) : [coinContract('native', network.passphrase)]
  return { guard, owner, kind, tree, approvals, until, coins }
}
