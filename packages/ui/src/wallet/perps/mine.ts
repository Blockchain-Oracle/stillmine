/** Their own trades: the ones that are open, how the others ended, and which of them a line of Activity is about. */
import { type Action, isRunning } from '@stillmine/core/flow'
import { toUnits } from '@stillmine/core/money'
import type { Item } from '@stillmine/core/read/activity'
import type { Row } from '@stillmine/core/read/rows'
import type { Open } from '@stillmine/core/trade/check'
import type { Ended } from '@stillmine/core/trade/ended'
import { hasTrades, nobodyAt, tradesQuery } from '@stillmine/core/trade/query'
import { useQuery } from '@tanstack/react-query'
import { useCallback } from 'react'
import { useAroundWallet, useSaved, useWallet } from '../bindings.tsx'

/**
 * Every trade that's open, read from Stellar. `looks`: also for somebody without a wallet here, who only wants to know
 * whether the market is open.
 */
export function useTrades(near = true, looks = false) {
  const { actions } = useWallet()
  const { network, owner, guard } = useSaved()
  const theirs = actions.filter((a) => a.what.kind === 'trade' && a.owner === owner && a.network === network)
  const since = theirs.reduce((n, a) => Math.max(n, a.end?.block ?? 0), 0)
  const q = tradesQuery(network, owner, guard || (looks ? nobodyAt(network) : ''), since)
  // In the middle of one an answer could have it or not. Its end brings a new one.
  const moving = theirs.some(isRunning)
  const read = useQuery({
    ...q,
    ...(!near && { enabled: false }),
    staleTime: 5_000,
    ...(moving && { refetchInterval: false }),
  })
  return { ...read, late: (read.data?.block ?? 0) < since }
}

/** One just went away, so how it ended is on its way to our server. In milliseconds between two looks. */
const SOON = 2_000

/** How theirs ended, the newest first. A market forgets a trade the moment it's closed, so our server keeps that. */
export function useEnded(near = true, soon = false) {
  const { server } = useAroundWallet()
  const { network, owner, guard } = useSaved()
  return useQuery({
    queryKey: [network, owner, 'ended'],
    queryFn: ({ signal }) => server.ended(network, guard ?? '', signal),
    ...{ enabled: near && !!guard && hasTrades(network), staleTime: 15_000 },
    ...(soon && { refetchInterval: SOON }),
  })
}

export type Which = Pick<Open, 'on' | 'long' | 'times'> & { ended?: Ended }
/** Seconds the money of one that closed by itself may take to get home, and what two clocks may differ by. */
const [HOME, OFF] = [7 * 86_400, 30]

/** An opening says all of it. What came after only names it by its market's number, or by nothing at all. */
export function whichOf(r: Row, open: readonly Open[], ended: readonly Ended[]): Which | undefined {
  const { trade: x } = r
  if (!x) return undefined
  const is = (e: Ended): Which => ({ on: e.on, long: e.long, times: e.times, ended: e })
  const its = ended.find((e) => e.hash === r.hash)
  if (its) return is(its)
  if (x.on && x.long !== undefined && x.times) return { on: x.on, long: x.long, times: x.times }
  if (x.does === 'by-itself') {
    const units = toUnits(r.amount ?? '0')
    const at = r.at / 1_000
    const one = ended.find(
      (e) =>
        (e.why !== 'self' || e.by === 'zenex') &&
        BigInt(e.back) === units &&
        e.at <= at + OFF &&
        e.at > at - HOME,
    )
    return one && is(one)
  }
  if (x.id) return open.find((o) => o.id === x.id) ?? ended.find((e) => e.id === x.id)
  // Zenex has only one each way, so the way names it: the first that ended after this, or the one that's open.
  const next = ended.findLast((e) => e.by === 'zenex' && e.long === x.long && e.at > r.at / 1_000 - OFF)
  return next ? is(next) : open.find((o) => o.by === 'zenex' && o.long === x.long)
}

/** For one of them, on its own paper. */
export function useWhichOf(r: Row | undefined) {
  const { data: open } = useTrades()
  const { data: ended, isPending } = useEnded(!!r?.trade)
  return {
    which: r && whichOf(r, open?.open ?? [], ended ?? []),
    /** Nothing asks anymore, or it couldn't be read. */
    waits: r?.kind === 'trade-back' && isPending,
  }
}

/** For a list. Nothing is asked for as long as every line says it itself. */
export function useWhich(items: readonly Item[]) {
  const unsaid = items.some((i) => i.from === 'stellar' && !!i.row.trade && !i.row.trade.on)
  const { data: open } = useTrades()
  const { data: ended } = useEnded(unsaid)
  return useCallback(
    (r: Row) => (r.trade ? whichOf(r, open?.open ?? [], ended ?? []) : undefined),
    [open, ended],
  )
}
