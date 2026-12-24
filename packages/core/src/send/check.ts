/** What can be said while someone is still typing. No network, no waiting. */
import { isAddress } from '../address.ts'
import { RESERVE } from '../config/index.ts'
import { toUnits } from '../money.ts'

export type SendProblem =
  | 'no-address'
  | 'bad-address'
  | 'own-address'
  | 'no-amount'
  | 'bad-amount'
  | 'too-much'
  /** Enough in the wallet, but Stellar or a later change needs some of it. */
  | 'kept-back'
  /** Known after a look at the receiver. */
  | 'opens-with-more'
  | 'must-open-first'
  | 'cannot-receive'

export interface Holding {
  id: string
  units: bigint
  /** What can leave now. */
  free: bigint
}

/** How much XLM can leave. `things` is what Stellar counts: coins added, keys, offers. */
export const freeXlm = (units: bigint, things: number, offered = 0n, change = true): bigint => {
  const kept = BigInt(2 + things) * RESERVE.each + offered + (change ? RESERVE.change : 0n)
  return units > kept ? units - kept : 0n
}

export function parseAmount(text: string): bigint | undefined {
  try {
    return toUnits(text.trim().replace(/^\./, '0.').replace(/\.$/, ''))
  } catch {
    return undefined
  }
}

export function checkTyped(p: {
  to: string
  amount: string
  from: string
  coin: Holding
}): SendProblem | undefined {
  if (!p.to) return 'no-address'
  if (!isAddress(p.to)) return 'bad-address'
  if (p.to === p.from) return 'own-address'
  if (!p.amount) return 'no-amount'
  const units = parseAmount(p.amount)
  if (units === undefined) return 'bad-amount'
  if (units === 0n) return 'no-amount'
  if (units > p.coin.units) return 'too-much'
  if (units > p.coin.free) return 'kept-back'
  return undefined
}

export interface Receiver {
  opened: boolean
  /** Coins it accepts. */
  coins: string[]
}

/** After looking the receiver up. */
export function checkReceiver(r: Receiver, coin: string, units: bigint): SendProblem | undefined {
  if (coin === 'native') return !r.opened && units < RESERVE.opens ? 'opens-with-more' : undefined
  if (!r.opened) return 'must-open-first'
  return r.coins.includes(coin) ? undefined : 'cannot-receive'
}
