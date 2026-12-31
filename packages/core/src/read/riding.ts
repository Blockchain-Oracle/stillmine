/**
 * Money of theirs in a round of Up or Down, or in a trade. It left their address and it's still theirs, so the total
 * counts it: a trade as it would close now, and a bet at what was put in. For the line over time it also says when each
 * of them won or lost.
 */
import { endsAt, roundIn, roundName } from '../rounds/check.ts'
import type { Mine } from '../rounds/query.ts'
import { type Open, wonAt, worthAt } from '../trade/check.ts'
import type { Ended } from '../trade/ended.ts'
import type { Moves } from './moves.ts'

export interface Turn {
  /** Milliseconds. All of it happened then or, with `from`, bit by bit from there on. */
  at: number
  from?: number
  /** Dollars, below zero for a loss. */
  by: number
}
export interface Riding {
  /** Dollars: everything that's in one now. */
  usd: number
  turns: readonly Turn[]
  /** The contracts of theirs it goes through. Somebody else's can use the same words. */
  through: readonly string[]
}

const FULL = 1e7
const dollars = (units: bigint | string) => Number(units) / FULL

type Price = (on: Open['on']) => bigint | undefined
/** What's in all of them now, in dollars. A trade nobody can price right now counts as what was put in. */
export const inPlay = (mine: Mine | undefined, open: readonly Open[], price: Price) => ({
  // What a round couldn't pay out waits there, and it's still theirs.
  bets: (mine?.rounds ?? []).reduce(
    (n, { stake }) => n + dollars(stake.up + stake.down),
    dollars(mine?.unpaid ?? 0n),
  ),
  trades: open.reduce((n, o) => {
    const now = price(o.on)
    return n + dollars(now ? worthAt(o, now) : o.put)
  }, 0),
})

export function ridingOf(p: {
  now: number
  moves: Moves | undefined
  through: readonly string[]
  mine: Mine | undefined
  open: readonly Open[]
  ended: readonly Ended[]
  price: Price
}): Riding {
  const { bets, trades } = inPlay(p.mine, p.open, p.price)
  const still = new Set(p.mine?.rounds.map((x) => roundName(x.round)))
  const over = new Map<string, Turn>()
  for (const { at, rides, by } of p.moves?.list ?? []) {
    if (!rides?.round || still.has(rides.round) || (rides.by && !p.through.includes(rides.by))) continue
    const round = roundIn(rides.round)
    if (!round) continue
    // Whoever lost never hears of that money again, so it was gone when the round was over.
    const was = over.get(rides.round) ?? { at: endsAt(round) * 1_000, by: 0 }
    const [units = '0'] = Object.values(by)
    over.set(
      rides.round,
      rides.usd !== undefined
        ? { ...was, by: was.by - rides.usd }
        : { at, by: was.by + Math.max(0, dollars(units)) },
    )
  }
  return {
    usd: bets + trades,
    through: p.through,
    turns: [
      ...over.values(),
      ...p.ended.map((e) => ({ at: e.at * 1_000, by: dollars(e.back) - dollars(e.put) })),
      ...p.open.map((o) => {
        const now = p.price(o.on)
        // Our own contract adds up what came back of a trade. Each part of that is among the ended ones too.
        const told = o.back ? p.ended.filter((e) => e.id === o.id && e.by === o.by) : []
        const by = now
          ? told.reduce((n, e) => n - dollars(e.back) + dollars(e.put), dollars(wonAt(o, now)))
          : 0
        return { at: p.now, by, ...(o.since && { from: o.since * 1_000 }) }
      }),
    ],
  }
}

/** What was in all of them at some moment, from what's in them after it: `later` is that, with every move since undone. */
export const rodeAt = (turns: readonly Turn[], later: number, at: number) =>
  Math.max(
    0,
    later -
      turns.reduce((n, x) => {
        if (at >= x.at) return n
        const part = x.from === undefined || at <= x.from ? 1 : (x.at - at) / (x.at - x.from)
        return n + x.by * part
      }, 0),
  )
