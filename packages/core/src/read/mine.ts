/**
 * Everything of theirs in one sum: their coins, what earns less what's owed, and what's in trades and rounds. The big number on Home, the bar that
 * shows how it's split and the line over time all come from here, so no two of them can disagree.
 */
import type { Action } from '../flow/action.ts'
import { type Held, type Pooled, worth } from './holdings.ts'

/** Where money of theirs can be. Each has its own list on Home. */
export type Part = 'coins' | 'earning' | 'trades'

export interface Mine {
  /** In dollars. Nothing when a price is missing, so a screen shows a dash and never too little. */
  of: Record<Part, number | undefined>
  /** All of it, less what's owed. Nothing when any part of it couldn't be priced. */
  total: number | undefined
}

/** `trades`: dollars, as things stand. */
export function mineOf(coins: readonly Held[], there: readonly Pooled[], trades = 0): Mine {
  const of = { coins: worth(coins), earning: worth(there), trades }
  return {
    of,
    total: of.coins === undefined || of.earning === undefined ? undefined : of.coins + of.earning + trades,
  }
}

/** The lists that money moves to and from when somebody lends, bets or trades, each with the block it was read at. */
export type ReadAt = Partial<Record<'home' | 'earn' | 'bet' | 'trade', number>>

/**
 * Whether one of two lists already knows of something that's done and the other doesn't. Then the money is missing
 * from both or counted in both, and their sum is wrong until the second one is read.
 */
export const isBetween = (actions: readonly Pick<Action, 'what' | 'end'>[], read: ReadAt): boolean =>
  actions.some(({ what: { kind }, end }) => {
    const other = kind === 'earn' || kind === 'bet' || kind === 'trade' ? read[kind] : undefined
    if (!end || !read.home || !other) return false
    return read.home >= end.block !== other >= end.block
  })

/** What's in the pool by coin, less what's owed there: smallest units, and below zero for more debt than money. */
export function inPool(there: readonly Pooled[]): Record<string, bigint> {
  const all: Record<string, bigint> = {}
  for (const p of there) all[p.id] = (all[p.id] ?? 0n) + (p.as === 'owed' ? -p.units : p.units)
  return all
}
