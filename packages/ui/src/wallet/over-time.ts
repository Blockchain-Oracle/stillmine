/** Everything they have over time, and what made it go up or down. */

import { t } from '@lingui/core/macro'
import { OURS } from '@stillmine/core/config'
import type { Earn } from '@stillmine/core/flow'
import { fromUnits } from '@stillmine/core/money'
import type { Pooled } from '@stillmine/core/read/holdings'
import type { Home } from '@stillmine/core/read/home'
import { inPool } from '@stillmine/core/read/mine'
import { balanceLine, type Line, type Move, type Moves, readTo } from '@stillmine/core/read/moves'
import { LOOKS, SPANS, type Span } from '@stillmine/core/read/price'
import { chartOf, movesQuery } from '@stillmine/core/read/query'
import type { Riding } from '@stillmine/core/read/riding'
import { useQueries, useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef } from 'react'
import { useMinute } from '../data.tsx'
import { STANDS, useAroundWallet, useNames, useSaved, useWaited, useWallet } from './bindings.tsx'

/** How far back a line goes, said after how much changed. */
export const SAID: Record<Span, string> = {
  get '1D'() {
    return t`in 24h`
  },
  get '1W'() {
    return t`this week`
  },
  get '1M'() {
    return t`this month`
  },
  get '1Y'() {
    return t`this year`
  },
}
/** Somebody who paid or was paid, or a swap, where it happened on the line. */
export interface Mark {
  id: string
  at: number
  /** Dollars, below zero when it went out. */
  worth: number
  who?: string
  /** What they're called, when there's a name for them. */
  name?: string | undefined
  /** The coin that came, or that went. */
  coin: string
  amount: string
  /** For a swap: what was given for it. */
  gave?: { coin: string; amount: string }
  /** It went into the pool, or came back from there. */
  does?: Earn['does']
  /** The coin whose picture stands there, when it isn't the one that came. */
  shows?: string
}

export const MINUTE = 60_000
/** Adverts arrive as a few millionths of a coin. Whoever sent those doesn't stand on the line. */
export const CRUMB = 0.01

/** What moved here. Something new in the history means there's something new in this too. */
export function useMoves(home?: Home) {
  const { server } = useAroundWallet()
  const { network, owner } = useSaved()
  const last = home?.history?.rows[0]?.id
  const q = useQuery({ ...movesQuery(server, network, owner, last), enabled: !!home?.opened && !!last })
  const { data, refetch } = q
  const old = !!data && !!last && data.last !== last
  useEffect(() => {
    if (old) void refetch()
  }, [old, refetch])
  return q
}

type Part = { id: string; units: bigint; kept?: bigint; each?: number }

export function useOverTime({
  home,
  every,
  there,
  riding,
  between,
  span,
}: {
  home: Home | undefined
  /** Missing while part of it is still being read. */
  every: readonly Part[] | undefined
  /** What they have in the pool, less what they owe there. It's theirs, so it's in the line. Missing: nobody knows. */
  there?: readonly Pooled[] | undefined
  /** What's in rounds and trades. */
  riding?: Riding | undefined
  /** Their money is moving from one list to another, and one of the two doesn't know it yet. */
  between?: boolean
  span: Span
}) {
  const { server } = useAroundWallet()
  const { network, guard } = useSaved()
  const minute = Math.floor(useMinute() / MINUTE)
  const names = useNames()
  const moves = useMoves(home)
  const coins = (every ?? []).map(({ id, units, kept = 0n }): Part => {
    const each = home?.prices[id]?.usd
    return { id, units, kept, ...(each !== undefined && { each }) }
  })
  const pool = there && inPool(there)
  // A coin that's all in the pool still has a price of its own over time.
  for (const id of Object.keys(pool ?? {}))
    if (!coins.some((c) => c.id === id)) {
      const each = home?.prices[id]?.usd
      coins.push({ id, units: 0n, ...(each !== undefined && { each }) })
    }
  const priced = coins
    .filter((c) => (c.units || c.kept || pool?.[c.id]) && c.each !== undefined)
    .map((c) => c.id)
  const charts = useQueries({
    queries: priced.map((coin) => ({
      queryKey: ['chart', network, coin, span],
      queryFn: ({ signal }: { signal: AbortSignal }) => chartOf(server, network, coin, span, signal),
      ...{ staleTime: 5 * MINUTE, refetchInterval: 5 * MINUTE },
    })),
  })
  const read = charts.every((c) => c.data)
  /** Answers come every few seconds, and most of them say the same again. The line is only worked out for new ones. */
  const what = [
    ...[span, minute, moves.dataUpdatedAt, read, every ? 'all' : ''],
    ...coins.map((c) => `${c.id} ${c.units} ${c.kept} ${c.each} ${pool?.[c.id] ?? ''}`),
    ...charts.map((c) => c.dataUpdatedAt),
    // Its price moves all the time, and a minute later it's in the line.
    riding && there ? riding.turns.length : '',
  ].join(' ')
  // biome-ignore lint/correctness/useExhaustiveDependencies: `what` is all of them, in words
  const line = useMemo<Line | undefined>(() => {
    if (!every || !moves.data || !read || !(priced.length || riding)) return undefined
    return balanceLine({
      ...{ span, coins, moves: moves.data, now: Date.now() },
      charts: Object.fromEntries(priced.map((id, i) => [id, charts[i]?.data])),
      ...{ there: pool && { guard, units: pool }, riding: there && riding },
    })
  }, [what])
  // The last one stays until the next is there, so the line bends into it and never goes away in between.
  const last = useRef<{ line: Line; span: Span }>(undefined)
  // The record of what they did comes after its money. Without it, what they put into Earn would look like a gain.
  const { actions } = useWallet()
  const [holds, record] = [home?.block ?? 0, readTo(moves.data) ?? 0]
  const behind = actions.some(
    (a) => a.owner === home?.address && !!a.end && a.end.block <= holds && a.end.block > record,
  )
  const waits = !!between || behind
  const tooLong = useWaited(STANDS, waits)
  if (line && !(waits && !tooLong && last.current?.span === span)) last.current = { line, span }
  const shown = last.current

  const prices = home?.prices
  const marks = useMemo(
    () => (shown && moves.data ? marksIn(moves.data, shown.line, prices ?? {}, names) : []),
    [shown, moves.data, prices, names],
  )
  return {
    shown,
    marks,
    moves: moves.data,
    failed: !shown && (moves.isError || charts.some((c) => c.isError)),
    busy: moves.isFetching || charts.some((c) => c.isFetching),
    again: () => {
      if (moves.isError) void moves.refetch()
      for (const c of charts) if (c.isError) void c.refetch()
    },
  }
}

const whole = (units: string) => {
  const n = BigInt(units)
  return fromUnits(n < 0n ? -n : n)
}
/** What a move did, when a person did it, or it was a swap or the pool. The rest of what moves a balance has no face. */
export function markOf(m: Move, prices: Home['prices']): Omit<Mark, 'name'> | undefined {
  const all = Object.entries(m.by).filter(([, u]) => u !== '0')
  const came = all.find(([, u]) => !u.startsWith('-'))
  const went = all.find(([, u]) => u.startsWith('-'))
  const main = came ?? went
  if (!main) return undefined
  const [coin, units] = main
  const worth = all.reduce((sum, [c, u]) => sum + (Number(u) / 1e7) * (prices[c]?.usd ?? 0), 0)
  const is = { id: m.id, at: m.at, worth, coin, amount: whole(units) }
  if (m.who) return { ...is, who: m.who }
  if (m.does) return { ...is, does: m.does }
  if (!came || !went) return undefined
  return { ...is, gave: { coin: went[0], amount: whole(went[1]) } }
}
const marksIn = (
  { list }: Moves,
  { points }: Line,
  prices: Home['prices'],
  names: (address: string) => string | undefined,
): Mark[] =>
  list
    .filter((m) => m.at >= (points[0]?.[0] ?? 0))
    .flatMap((m) => {
      const is = markOf(m, prices)
      if (!is || (Math.abs(is.worth) < CRUMB && !is.gave)) return []
      return [is.who ? { ...is, name: names(is.who) } : is]
    })

/** What Testnet gives a new address, in Stellar's smallest units. */
const FREE = '100000000000'

/** Everybody they've paid or been paid by, the last one first, with the last payment of each. */
export function useLastPeople(
  moves: Moves | undefined,
  prices: Home['prices'] | undefined,
  most = 12,
): Mark[] {
  const names = useNames()
  const { place } = useSaved()
  return useMemo(() => {
    const met = new Map<string, Mark>()
    // Whatever gives out Testnet's free coins isn't somebody they know, and neither are we.
    const first = place.friendbot ? moves?.list.at(-1) : undefined
    const free = first?.by.native === FREE ? first.who : undefined
    for (const m of moves?.list ?? []) {
      if (met.size === most) break
      const is =
        m.who && m.who !== free && !OURS.includes(m.who) && !met.has(m.who)
          ? markOf(m, prices ?? {})
          : undefined
      // A coin without a price counts too: it's still somebody.
      if (is?.who && Number(is.amount) >= CRUMB) met.set(is.who, { ...is, name: names(is.who) })
    }
    return [...met.values()]
  }, [moves, prices, most, names, place])
}

/** How much of the past there is to show. A wallet from this morning has one picture of it, not four of the same. */
export function spansOf(moves: Moves | undefined): readonly Span[] {
  const age = !moves ? 0 : moves.opened ? Date.now() - moves.since : Number.POSITIVE_INFINITY
  return SPANS.filter((_, i) => i === 0 || age > LOOKS[SPANS[i - 1] as Span].back)
}
