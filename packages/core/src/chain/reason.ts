/** Turns Stellar's refusals into something the wallet has words for. */
import type { Event, Reason } from '../flow/action.ts'
import type { Refused } from './send.ts'

/** The guard's own numbers, as in `contracts/guard/src/types.rs`. */
const GUARD: Record<number, Reason['code']> = { 2: 'key-removed', 11: 'too-old' }
const ALREADY_DONE = 1

/** A coin's own numbers, the same for every coin on Stellar's own system. */
const COIN: Record<number, Reason['code']> = {
  6: 'not-accepted',
  9: 'renew',
  10: 'too-little',
  11: 'blocked',
  13: 'not-accepted',
  14: 'opens-with-more',
}

/** `helped`: it was going through a one-time address. */
export function whyRefused(e: Refused, guard: string, coins: string[], helped = false): Reason | 'already' {
  const reason = (code: Reason['code']): Reason => ({ code, detail: e.detail.slice(0, 600) })
  // Only our own guard can say "already done". Another contract's number one means something else.
  if (e.by === guard && e.code === ALREADY_DONE) return 'already'
  if (/Error\(Auth, ExistingValue\)/.test(e.detail)) return 'already'
  if (e.code !== undefined && e.by) {
    if (e.by === guard) return reason(GUARD[e.code] ?? 'other')
    const code = (coins.includes(e.by) && COIN[e.code]) || 'other'
    return reason(helped && code === 'blocked' ? 'each-holder' : code)
  }
  return reason(/Error\(Auth, InvalidInput\)/.test(e.detail) ? 'too-old' : 'other')
}

export const refusal = (why: Reason | 'already', isPublic: boolean): Event =>
  why === 'already' ? { type: 'already' } : { type: 'refused', reason: why, public: isPublic }
