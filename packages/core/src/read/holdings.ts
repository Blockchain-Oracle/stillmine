/** What Home lists: each coin with what it's worth and how much of it can leave right now. */
import { type Action, isRunning } from '../flow/action.ts'
import { toUnits } from '../money.ts'
import { freeXlm, type Holding } from '../send/check.ts'
import type { Home } from './home.ts'

export interface Held extends Holding {
  code: string
  name: string
  issuer?: string
  /** Exact decimal text. */
  amount: string
  /** Missing when nobody trades it, or the price couldn't be read. */
  usd?: number
  /** The price's change over a day, as a part of one. */
  day?: number
  leaving: bigint
}

const NAMES: Record<string, string> = { native: 'Stellar Lumens' }

export function holdings(home: Home, actions: readonly Action[]): Held[] {
  const running = actions.filter(isRunning)
  return home.coins.map((c) => {
    const units = toUnits(c.amount)
    const leaving = running.reduce(
      (sum, a) => (a.what.coin.id === c.id ? sum + BigInt(a.what.amount) : sum),
      0n,
    )
    const most = c.id === 'native' ? freeXlm(units, home.things, toUnits(home.offered)) : units
    const price = home.prices[c.id]
    return {
      ...c,
      name: NAMES[c.id] ?? c.code,
      units,
      leaving,
      free: most > leaving ? most - leaving : 0n,
      ...(price && { usd: Number(c.amount) * price.usd, day: price.day }),
    }
  })
}

/** Coins `worth` leaves out because nobody trades them. Said beside the total, never left out in silence. */
export const unpriced = (list: readonly Held[]) =>
  list.filter((h) => h.units > 0n && h.usd === undefined).length

/**
 * Nothing when a price couldn't be read, so the screen shows a dash and never too little. XLM always has a price, so a
 * missing one means we failed to read it. Other coins may have none because nobody trades them: those are left out.
 */
export function worth(list: readonly Held[]): number | undefined {
  if (list.some((h) => h.id === 'native' && h.units > 0n && h.usd === undefined)) return undefined
  const priced = list.filter((h) => h.usd !== undefined)
  if (!priced.length && list.some((h) => h.units > 0n)) return undefined
  return priced.reduce((sum, h) => sum + (h.usd ?? 0), 0)
}
