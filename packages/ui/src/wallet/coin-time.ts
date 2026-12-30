/** One coin over time: what one of it cost, and how much of it was here. The same people stand on both lines. */
import type { Home } from '@stillmine/core/read/home'
import { balanceLine, type Line, type Moves } from '@stillmine/core/read/moves'
import type { Point, Span } from '@stillmine/core/read/price'
import { useMemo, useRef } from 'react'
import { useAround } from '../data.tsx'
import { useNames } from './bindings.tsx'
import { useChart } from './coin-asks.ts'
import { valueAt } from './line.tsx'
import { CRUMB, type Mark, MINUTE, markOf, useMoves } from './over-time.ts'

export interface Lines {
  span: Span
  /** Dollars for one. */
  price?: Line | undefined
  /** Whole coins. */
  have?: Line | undefined
}

/** `each`: what one costs now. The market's own line can be a quarter of an hour old. */
export function priceLine(points: readonly Point[], each: number | undefined): Line | undefined {
  const [first, last] = [points[0], points.at(-1)]
  if (!first || !last || points.length < 2) return undefined
  // Two at the same moment would be a payment.
  const all: Point[] =
    each === undefined ? [...points] : [...points, [Math.max(Date.now(), last[0] + MINUTE), each]]
  const end = all.at(-1)?.[1] ?? 0
  return { points: all, gained: end - first[1], part: end / first[1] - 1, young: false }
}

/** What there was at a moment. Before the wallet was opened there was nothing. */
export function thenOf(line: Line | undefined, at: number): number | undefined {
  const [first] = line?.points ?? []
  if (!line || !first) return undefined
  return at < first[0] ? (line.young ? 0 : first[1]) : valueAt(line.points, at)
}

/** Whoever paid or was paid in this coin, and every swap it was part of. */
const marksIn = (
  { list }: Moves,
  coin: string,
  each: number | undefined,
  names: (address: string) => string | undefined,
): Mark[] =>
  list.flatMap((m) => {
    const worth = (Number(m.by[coin] ?? 0) / 1e7) * (each ?? 1)
    const is = Math.abs(worth) < CRUMB ? undefined : markOf(m, {})
    if (!is) return []
    // This page is about one side of a swap, so the other one stands on its line.
    const shows = is.gave && (is.coin === coin ? is.gave.coin : is.coin)
    return [{ ...is, worth, ...(is.who && { name: names(is.who) }), ...(shows && { shows }) }]
  })

export function useCoinTime({
  home,
  coin,
  units,
  each,
  span,
}: {
  home: Home | undefined
  coin: string
  /** Missing for one they don't have. */
  units: bigint | undefined
  each: number | undefined
  span: Span
}) {
  const minute = Math.floor(useAround().now / MINUTE)
  const names = useNames()
  const moves = useMoves(home)
  const chart = useChart(coin, span)
  // biome-ignore lint/correctness/useExhaustiveDependencies: a minute later it ends a minute later
  const price = useMemo(() => chart.data && priceLine(chart.data, each), [chart.data, each, minute])
  // Every coin counts as one, so this line is how many there were.
  // biome-ignore lint/correctness/useExhaustiveDependencies: as above
  const have = useMemo(
    () =>
      moves.data && units !== undefined
        ? balanceLine({
            ...{ span, now: Date.now(), moves: moves.data, charts: {} },
            coins: [{ id: coin, units, each: 1 }],
          })
        : undefined,
    [moves.data, units, coin, span, minute],
  )
  // The last ones stay until the next are there, so a line bends into it and never goes away in between.
  const last = useRef<Lines>({ span })
  if (chart.data) last.current = { span, price, have }
  else if (last.current.span === span) last.current = { ...last.current, have }
  const lines = last.current
  const marks = useMemo(
    () => (moves.data ? marksIn(moves.data, coin, each, names) : []),
    [moves.data, coin, each, names],
  )
  return {
    lines,
    marks,
    /** Nobody trades it, or hardly. */
    quiet: !!chart.data && !price,
    failed: { price: !chart.data && chart.isError, have: !moves.data && moves.isError },
    busy: chart.isFetching || moves.isFetching,
    again: () => {
      if (chart.isError) void chart.refetch()
      if (moves.isError) void moves.refetch()
    },
  }
}
