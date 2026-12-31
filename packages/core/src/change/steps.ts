/**
 * What a change needs next. Our server and a phone on its own both follow this, and neither remembers anything that
 * matters: the account and the guard on Stellar say where it stands. No network and no clock in here.
 */
import type { Transaction } from '@stellar/stellar-sdk'
import { type AccountState, LIMITS } from '../chain/index.ts'
import { RESERVE } from '../config/index.ts'

export interface Paper {
  transaction: Transaction
  hash: string
  /** It only takes our guard's permissions back. Once there are none, it isn't needed. */
  releases?: boolean
}

/** One change, all signed. */
export interface Parts {
  /** The closing's hash. One change has one. */
  id: string
  opening?: Paper
  spare?: Paper
  middle: Paper[]
  closing: Paper
  renewals: Paper[]
  /** The one-time keys that can end it, one for each way in, as the account shows them. */
  strong: string[]
  /** Everything that can sign for the account once it's over. */
  after: string[]
  /** Someone's leaving: a normal key takes over. */
  leaves: boolean
  /** Coins, by contract, that our guard must have no permission for before they go. */
  releases: string[]
  /** It's opened for another site, and stays open until its time is over. The weak key it lets in for that. */
  visit?: string
}

export type End =
  | 'over'
  /** Closed, but with something on the account that isn't ours. Only a new change can take it off. */
  | 'strangers'
  /** Another change got in first. */
  | 'overtaken'
  /** The account is open, and nothing that was signed can close it well anymore. Only a new change can. */
  | 'dead'
  | 'too-little'

export type Next =
  | { do: 'store' }
  | { do: 'send'; paper: Paper; as: 'opening' | 'middle' | 'closing' }
  /** It's open for another site. */
  | { do: 'wait' }
  | { do: 'stop'; why: End }

const stop = (why: End): Next => ({ do: 'stop', why })
const send = (paper: Paper, as: 'opening' | 'middle' | 'closing'): Next => ({ do: 'send', paper, as })
const on = (a: AccountState) => a.signers.filter((s) => s.weight > 0)

/** Exactly as this change leaves it: these can sign, nothing else can, and the old key is off. */
export function asLeft(account: AccountState, p: Pick<Parts, 'after' | 'leaves'>): boolean {
  const now = on(account)
  const limits = p.leaves ? [0, 0, 0] : LIMITS
  return (
    account.oldKey === 0 &&
    account.thresholds.every((t, i) => t === limits[i]) &&
    now.length === p.after.length &&
    p.after.every((id) => now.some((s) => s.id === id))
  )
}

/**
 * XLM the account lacks to see a change through, or nothing. `after`: how many papers and keys it ends with, `coins`:
 * how many new ones it accepts. Stellar holds half an XLM for each, and what offers promise can't be used.
 */
export function lacks(account: AccountState, after: number, coins: number): bigint {
  const most = Math.max(account.things, account.things - on(account).length + after) + coins
  const need = BigInt(2 + most) * RESERVE.each + account.offered
  return need > account.xlm ? need - account.xlm : 0n
}

export interface Known {
  /** The guard has the next safe. Nothing ever closes without it, or nobody could open the account again. */
  stored: boolean
  /** The guard has no permission left for what `releases` names. */
  released: boolean
  /** Middle steps already tried. Each gets one try. */
  sent: ReadonlySet<string>
  /** There's no server, so the account has to carry the storing itself, which it only can once it's open. */
  alone?: boolean
  /** Its time isn't over yet, and nobody asked to close it. Only means something for a visit. */
  stays?: boolean
}

export function next(p: Parts, account: AccountState, { stored, released, sent, alone, stays }: Known): Next {
  const has = (id?: string) => !!id && on(account).some((s) => s.id === id)
  if (p.strong.some(has)) {
    if (account.sequence >= BigInt(p.closing.transaction.sequence)) return stop('dead')
    if (!stored) return { do: 'store' }
    const left = p.middle.filter(
      (m) => !sent.has(m.hash) && BigInt(m.transaction.sequence) > account.sequence,
    )
    const step = left.find((m) => !(m.releases && released))
    if (step) return send(step, 'middle')
    // Without that key there's nothing to stay open for.
    if (stays && has(p.visit)) return { do: 'wait' }
    // Once they've left, only their new key could stop the guard, so nobody leaves while it can still move a coin.
    return p.leaves && !released ? stop('dead') : send(p.closing, 'closing')
  }
  if (asLeft(account, p)) return stop('over')
  if (p.after.every(has)) return stop('strangers')
  const way = has(p.opening?.hash) ? p.opening : has(p.spare?.hash) ? p.spare : undefined
  if (!way) return stop('overtaken')
  const coins = p.middle.filter((m) =>
    m.transaction.operations.some((o) => o.type === 'changeTrust' && Number(o.limit) > 0),
  ).length
  // The weak key takes as much room as a coin.
  if (lacks(account, p.after.length, coins + (p.visit ? 1 : 0)) > 0n) return stop('too-little')
  return !stored && !alone ? { do: 'store' } : send(way, 'opening')
}
