/** Turns Stellar's refusals into something the wallet has words for. */
import { BRIDGE, LEND, NOETHER, ROUNDS, VAULTS, ZENEX } from '../config/index.ts'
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

const vaultOf = (contract: string) =>
  Object.values(VAULTS)
    .flatMap((all) => Object.values(all))
    .find((v) => v.at === contract)
/** A vault's own numbers. */
const VAULT: Record<number, Reason['code']> = {
  ...{ 2: 'pool-closed', 405: 'pool-closed', 1000: 'pool-closed' },
  ...{ 407: 'pool-full', 408: 'pool-full' },
}
/** The traders' pot says them in Noether's numbers, and there they mean something else than about a trade. */
const POT: Record<number, Reason['code']> = {
  ...{ 4: 'pool-closed', 40: 'pool-full', 43: 'pool-full', 66: 'price-moved', 93: 'too-soon' },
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

const isNoether = (contract: string) =>
  Object.values(NOETHER).some((n) => n.market === contract || n.router === contract)
/** Noether's own numbers, the same in all its contracts. */
const MARKET: Record<number, Reason['code']> = {
  ...{ 4: 'market-paused', 90: 'market-paused', 92: 'market-paused' },
  ...{ 30: 'price-old', 31: 'no-price', 32: 'no-price', 81: 'market-fast', 87: 'price-moved' },
  ...{ 23: 'market-full', 40: 'market-full', 82: 'market-full', 88: 'market-full', 89: 'market-full' },
  ...{ 20: 'trade-gone', 24: 'trade-gone', 60: 'trade-gone', 61: 'trade-gone', 67: 'trade-gone' },
  ...{ 22: 'trade-small', 27: 'trade-small', 41: 'trade-small', 65: 'stop-wrong', 91: 'trade-open' },
}
const isZenex = (contract: string) => Object.values(ZENEX).some((z) => z.market === contract)
/** Zenex's own, from its docs. What goes wrong when it fills an order never gets here. */
const ORDERS: Record<number, Reason['code']> = {
  ...{
    704: 'market-paused',
    705: 'market-paused',
    711: 'trade-small',
    712: 'market-full',
    714: 'market-full',
  },
  ...{ 715: 'market-full', 720: 'trade-gone', 721: 'trade-locked', 730: 'trade-gone', 731: 'too-old' },
  ...{ 733: 'market-full', 740: 'price-old', 741: 'price-moved', 782: 'price-old' },
}
/** As in `contracts/margin/src/types.rs`. */
const POCKET: Record<number, Reason['code']> = {
  ...{ 2: 'trade-open', 3: 'trade-gone', 4: 'trade-small', 5: 'price-moved', 6: 'too-much' },
  ...{ 7: 'stop-wrong', 8: 'no-price', 10: 'bring-money', 11: 'trade-gone' },
}

/**
 * `by`: it was going through a one-time address, through the exchange, to the pool, or to their own small contract for a
 * trade, whose address is `pocket`.
 */
export function whyRefused(
  e: Refused,
  guard: string,
  coins: string[],
  by?: 'helper' | 'exchange' | 'pool' | 'vault',
  pocket?: string,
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
    if (isNoether(e.by)) return reason(MARKET[e.code] ?? 'other')
    if (isZenex(e.by)) return reason(ORDERS[e.code] ?? 'other')
    if (e.by === pocket) return reason(POCKET[e.code] ?? 'other')
    if (isRounds(e.by)) return reason(ROUND[e.code] ?? 'other')
    if (isPool(e.by)) return reason(POOL[e.code] ?? 'other')
    const vault = vaultOf(e.by)
    if (vault) return reason((vault.shares ? POT : VAULT)[e.code] ?? 'other')
    const code = coins.includes(e.by) && COIN[e.code]
    // It has less lying there than they asked for, and what it handed over is what's missing.
    if (by === 'vault' && code === 'too-little') return reason('pool-full')
    if (by === 'exchange' && !code)
      return reason(e.code === LESS || e.code === MORE ? 'price-moved' : 'no-route')
    if (isBridge(e.by)) return reason('way-closed')
    return reason(by === 'helper' && code === 'blocked' ? 'each-holder' : code || 'other')
  }
  // So many pools that Stellar gives up on it.
  if (by === 'exchange' && /Error\(Budget, /.test(says)) return reason('no-route')
  return reason(/Error\(Auth, InvalidInput\)/.test(says) ? 'too-old' : 'other')
}

export const refusal = (why: Reason | 'already', isPublic: boolean): Event =>
  why === 'already' ? { type: 'already' } : { type: 'refused', reason: why, public: isPublic }
