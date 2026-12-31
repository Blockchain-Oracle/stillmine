/** Their money in rounds and trades, for every page that says what they have. */
import { ROUNDS } from '@stillmine/core/config'
import type { Home } from '@stillmine/core/read/home'
import { inPlay, type Riding, ridingOf } from '@stillmine/core/read/riding'
import type { Open } from '@stillmine/core/trade/check'
import { hasTrades } from '@stillmine/core/trade/query'
import { useHome, useSaved } from './bindings.tsx'
import { useMoves } from './over-time.ts'
import { usePricesNow } from './perps/live.ts'
import { useEnded, useTrades } from './perps/mine.ts'
import { useMine } from './rounds/mine.ts'

/** Milliseconds between two looks at the price, where a trade is only one of the things they have. */
const LOOKS = 10_000
const NONE: readonly Open[] = []

export function useRides() {
  const { data: home } = useHome()
  const { network, guard } = useSaved()
  const [rounds, trades] = [useMine(), useTrades()]
  const open = trades.data?.open ?? NONE
  const prices = usePricesNow(open.length > 0, LOOKS)
  const price = (on: Open['on']) => prices?.[on]
  const { bets, trades: worth } = inPlay(rounds.data, open, price)
  // Whoever never did it isn't told about it. With older pages still to come, nobody knows.
  const { history } = home ?? {}
  const did = (kind: 'bet' | 'trade') =>
    !!guard && !!home?.opened && (!history || !!history.more || history.rows.some((r) => r.kind === kind))
  const [noRounds, noTrades] = [
    !!ROUNDS[network] && !rounds.data && did('bet'),
    hasTrades(network) && !trades.data && did('trade'),
  ]
  return {
    ...{ rounds: rounds.data, open, price, bets, trades: worth, usd: bets + worth },
    /** The block each was read at. */
    read: { bet: rounds.data?.block, trade: trades.data?.block },
    many: open.length + (rounds.data?.rounds.length ?? 0),
    missing: noRounds || noTrades,
    waits: (noRounds && rounds.isLoading) || (noTrades && trades.isLoading),
  }
}

/** The same with its past, for the line over time. */
export function useRiding(home: Home | undefined, rides: ReturnType<typeof useRides>): Riding | undefined {
  const { guard } = useSaved()
  const { data: moves } = useMoves(home)
  const theirs = moves?.list.some((m) => m.rides)
  const { data: ended } = useEnded(!!moves?.list.some((m) => m.rides && !m.rides.round))
  if (!guard || (!theirs && !rides.many)) return undefined
  const { rounds: mine, open, price } = rides
  return ridingOf({ ...{ now: Date.now(), moves, mine, open, price }, through: [guard], ended: ended ?? [] })
}
