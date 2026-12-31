/** What Home lists: each coin with what it's worth and how much of it can leave right now. */
import {
  BLEND_DOLLAR,
  GIFT,
  type NetworkId,
  NOETHER_DOLLAR,
  type VaultId,
  ZENEX_DOLLAR,
} from '../config/index.ts'
import type { Mine } from '../earn/check.ts'
import type { Vault } from '../earn/vaults.ts'
import { type Action, lends, takes } from '../flow/action.ts'
import { fromUnits, toUnits } from '../money.ts'
import { freeXlm, type Holding } from '../send/check.ts'
import type { Home } from './home.ts'

export interface Held extends Holding {
  code: string
  name: string
  issuer?: string
  /** Exact decimal text of what's theirs to use, the same as `units`. */
  amount: string
  /** XLM on the address that nobody can use while it's open. It's Stellar's deposit, so it isn't in `units`. */
  kept: bigint
  /** Missing when nobody trades it, or the price couldn't be read. */
  usd?: number
  /** What one of it costs, in dollars. */
  each?: number
  /** The price's change over a day, as a part of one. */
  day?: number
  /** What's on its way out, with the XLM a one-time address borrows on the way. */
  leaving: bigint
  /** The part of it that somebody else gets. */
  going: bigint
}

/** On Testnet two markets take only a dollar of their own. It has the same three letters as the one people know. */
const THEIRS: Record<string, string> = {
  [NOETHER_DOLLAR]: 'Noether USDC',
  [ZENEX_DOLLAR]: 'Zenex USDC',
  [BLEND_DOLLAR]: 'Blend USDC',
}
const NAMES: Record<string, string> = { native: 'Lumens', ...THEIRS }
/** It got its place here on the way into a market, and none of it is left. Nobody came for it, so no list has it. */
export const isLeftover = (h: Pick<Held, 'id' | 'units'>) => h.id in THEIRS && h.units === 0n

export function holdings(home: Home, actions: readonly Action[]): Held[] {
  return home.coins.map((c) => {
    const there = toUnits(c.amount)
    // With the old key on, it isn't a wallet of ours yet. Then it's the number their own wallet shows.
    const units =
      c.id === 'native' && !home.oldKey ? freeXlm(there, home.things, toUnits(home.offered)) : there
    const leaving = actions.reduce((sum, a) => sum + takes(a, c.id), 0n)
    const lent = actions.reduce((sum, a) => sum + lends(a, c.id), 0n)
    const price = home.prices[c.id]
    return {
      ...c,
      name: NAMES[c.id] ?? c.code,
      amount: fromUnits(units),
      kept: there - units,
      units,
      leaving,
      going: leaving - lent,
      free: units > leaving ? units - leaving : 0n,
      ...(price && { usd: Number(fromUnits(units)) * price.usd, each: price.usd, day: price.day }),
    }
  })
}

/** Money of theirs that's in the pool or in somebody's vault, or that they owe. */
export interface Pooled {
  as: 'lent' | 'down' | 'owed'
  vault?: VaultId
  id: string
  code: string
  units: bigint
  /** Below zero for what's owed. Missing when there's no price. */
  usd?: number
}
export function pooled(
  pool: { mine?: Mine; vaults?: readonly Pick<Vault, 'id' | 'coin' | 'mine'>[] } | undefined,
  prices: Home['prices'],
): Pooled[] {
  const one = (as: Pooled['as'], id: string, units: bigint, vault?: VaultId): Pooled[] => {
    if (units <= 0n) return []
    const price = prices[id]?.usd
    const usd = price === undefined ? undefined : Number(fromUnits(units)) * price
    const what = { as, id, code: id === 'native' ? 'XLM' : (id.split(':')[0] ?? id), units }
    return [
      { ...what, ...(vault && { vault }), ...(usd !== undefined && { usd: as === 'owed' ? -usd : usd }) },
    ]
  }
  const all = (as: Pooled['as']) =>
    Object.entries(pool?.mine?.[as] ?? {}).flatMap(([id, units]) => one(as, id, units))
  return [
    ...all('lent'),
    ...(pool?.vaults ?? []).flatMap((v) => one('lent', v.coin, v.mine, v.id)),
    ...[...all('down'), ...all('owed')],
  ]
}

/** Coins `worth` leaves out because nobody trades them. Said beside the total, never left out in silence. */
export const unpriced = (list: readonly Counted[]) =>
  list.filter((h) => h.units > 0n && h.usd === undefined).length

type Counted = Pick<Held, 'id' | 'units' | 'usd'>
/**
 * All of it, with what's lent and put down, less what's owed. Nothing when a price couldn't be read, so the screen shows a dash and never too little. XLM always has a price, so a
 * missing one means we failed to read it. Other coins may have none because nobody trades them: those are left out.
 */
export function worth(list: readonly Counted[]): number | undefined {
  if (list.some((h) => h.id === 'native' && h.units > 0n && h.usd === undefined)) return undefined
  const priced = list.filter((h) => h.usd !== undefined)
  if (!priced.length && list.some((h) => h.units > 0n)) return undefined
  return priced.reduce((sum, h) => sum + (h.usd ?? 0), 0)
}

/** Adverts arrive as a few millionths of an XLM. That's nobody's first money. */
const ADVERT = 100_000n
/**
 * There's money here that somebody would miss. A new wallet holds only what our server put in so that it exists; an
 * address that was somebody's before, or was opened with their own XLM, never got that.
 */
export function theirOwn(home: Home, network: NetworkId): boolean {
  const gift = GIFT[network]
  // Without its history nobody can tell, so what we may have given isn't counted.
  const given = home.history?.rows.some((r) => r.kind === 'opened' && !!r.deposit) ?? true
  return home.coins.some((c) => toUnits(c.amount) > (c.id === 'native' ? ADVERT + (given ? gift : 0n) : 0n))
}
