/** Turns Stellar's refusals into something the wallet has words for. */
import { BRIDGE, LEND, ROUNDS } from '../config/index.ts'
import type { Event, Reason } from '../flow/action.ts'
import type { Refused } from './send.ts'

/** The guard's own numbers, as in `contracts/guard/src/types.rs`. */
const GUARD: Record<number, Reason['code']> = { 2: 'key-removed', 6: 'price-moved', 11: 'too-old' }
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

/** What the exchange says when it would bring less than the least, or cost more than the most. */
const [LESS, MORE] = [2006, 2020]

const isPool = (contract: string) => Object.values(LEND).some((l) => l.pool === contract)
const isBridge = (contract: string) => Object.values(BRIDGE).some((b) => b.takes === contract)
/** The pool's own numbers. */
const POOL: Record<number, Reason['code']> = {
  1204: 'pool-closed',
  1205: 'too-much',
  1206: 'pool-closed',
  1207: 'pool-full',
  1210: 'no-price',
  1212: 'being-sold',
  1220: 'pool-full',
  1223: 'pool-closed',
  1224: 'too-much',
}

const isRounds = (contract: string) => Object.values(ROUNDS).some((r) => r.at === contract)
/** As in `contracts/rounds/src/types.rs`. */
const ROUND: Record<number, Reason['code']> = {
  2: 'round-closed',
  3: 'round-closed',
  5: 'round-most',
  6: 'round-most',
  7: 'round-waits',
  8: 'round-waits',
}

/** `by`: it was going through a one-time address, through the exchange, or to the pool. */
export function whyRefused(
  e: Refused,
  guard: string,
  coins: string[],
  by?: 'helper' | 'exchange' | 'pool',
): Reason | 'already' {
  const reason = (code: Reason['code']): Reason => ({ code, detail: e.detail.slice(0, 600) })
  // Stellar's own words. What follows is its log, and any contract can write in that.
  const [says = ''] = e.detail.split('\n')
  // Only our own guard can say "already done". Another contract's number one means something else.
  if (e.by === guard && e.code === ALREADY_DONE) return 'already'
  if (/Error\(Auth, ExistingValue\)/.test(says)) return 'already'
  if (e.code !== undefined && e.by) {
    // Less came out than there was a moment ago.
    if (by === 'pool' && e.by === guard && e.code === 6) return reason('pool-full')
    if (e.by === guard) return reason(GUARD[e.code] ?? 'other')
    if (isRounds(e.by)) return reason(ROUND[e.code] ?? 'other')
    const code = coins.includes(e.by) && COIN[e.code]
    if (by === 'exchange' && !code)
      return reason(e.code === LESS || e.code === MORE ? 'price-moved' : 'no-route')
    if (isBridge(e.by)) return reason('way-closed')
    if (isPool(e.by)) return reason(POOL[e.code] ?? 'other')
    return reason(by === 'helper' && code === 'blocked' ? 'each-holder' : code || 'other')
  }
  // So many pools that Stellar gives up on it.
  if (by === 'exchange' && /Error\(Budget, /.test(says)) return reason('no-route')
  return reason(/Error\(Auth, InvalidInput\)/.test(says) ? 'too-old' : 'other')
}

export const refusal = (why: Reason | 'already', isPublic: boolean): Event =>
  why === 'already' ? { type: 'already' } : { type: 'refused', reason: why, public: isPublic }
