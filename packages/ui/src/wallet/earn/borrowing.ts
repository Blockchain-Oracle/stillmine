/** What stands behind a loan, how much more it could be, and where it ends. In the pool's own prices, because it ends by those. */
import { t } from '@lingui/core/macro'
import { EARN } from '@stillmine/core/config'
import { poolCoin } from '@stillmine/core/earn/check'
import { freeDown, leastDown, mostOwed, soldAt } from '@stillmine/core/earn/sums'
import { isRunning } from '@stillmine/core/flow'
import { thingOf } from '@stillmine/core/market'
import { holdings } from '@stillmine/core/read/holdings'
import { WHY } from '@stillmine/core/words'
import { useHome, useMarket, useMarketLine, usePool, useSaved, useWallet } from '../bindings.tsx'
import { useHeld } from '../market/trade.tsx'
import { usdOf } from '../rounds/slips.ts'
import { useLoan } from './loan.ts'

const XLM = 'native'
const ONE = 10_000_000n
/** How many times the Lumens cover the loan, from the least there may be to five times. */
export const COVER = [1.5, 1.6, 1.75, 2, 2.25, 2.5, 3, 3.5, 4, 5] as const
/** Half of what Lumens cost: where the row of steps begins. */
export const BEGINS = 4
export const coverAt = (step: number) => COVER[step - 1] ?? 2
/** How far Lumens can fall before a loan covered like that ends. */
export const fallAt = (step: number) => 1 - 1 / coverAt(step)
/** The step that's nearest to a fall. */
export const stepAt = (fall: number) =>
  COVER.reduce(
    (best, _, i) => (Math.abs(fallAt(i + 1) - fall) < Math.abs(fallAt(best) - fall) ? i + 1 : best),
    1,
  )

const smaller = (a: bigint, b: bigint) => (a < b ? a : b)

/** A loan that ends below so much of the price never does. */
const NEVER = 0.005

export function useBorrowing() {
  const { network } = useSaved()
  const { actions } = useWallet()
  const { data: home } = useHome()
  const { data: market } = useMarket()
  const q = usePool(true)
  const pool = q.data
  const { loan, sides, borrows, noPrice, unread, prices } = useLoan(true)
  const list = home ? holdings(home, actions) : []
  const xlm = list.find((h) => h.id === XLM)?.free ?? 0n
  const there = pool && poolCoin(pool, borrows)
  const least = pool?.least ?? 0
  const listed = thingOf(market?.things ?? [], XLM)
  const usd = useHeld(listed?.usd ?? home?.prices[XLM]?.usd)
  /** What Lumens cost where the loan is, which on Testnet is nobody's real price. */
  const price = sides?.down.usd
  const line = useMarketLine(XLM, '1Y')

  /** What has to be put down on top of what's there, for that much more. */
  const needs = (more: bigint, times: number) => {
    const all = sides && leastDown(loan.owed + more, sides, least, times)
    if (all === undefined) return undefined
    const lacks = all > loan.down ? all - loan.down : 0n
    // Whole Lumens, because that's a number they can read. Never more than they have.
    const whole = ((lacks + ONE - 1n) / ONE) * ONE
    return lacks <= xlm && whole > xlm ? xlm : whole
  }
  /** The most that could be borrowed on top, with that much room. A little less than all of it, for the seconds between. */
  const mostAt = (times: number) => {
    if (!sides || !there) return undefined
    const could = mostOwed(loan.down + xlm, sides, times * EARN.over * 1.001) - loan.owed
    return smaller(could > 0n ? could : 0n, there.room)
  }
  const endsAt = (down: bigint, owed: bigint) => (sides ? soldAt({ down, owed }, sides) : undefined)
  const selling = !!pool?.mine?.sold
  const shut = actions.some((a) => a.what.kind === 'earn' && isRunning(a))
    ? WHY['one-first']
    : pool && there && pool.status > 1
      ? pool.status < 4
        ? t`Nobody can borrow right now`
        : WHY['pool-closed']
      : noPrice
        ? WHY['no-price']
        : undefined

  return {
    ...{ home, pool, there, loan, sides, borrows, xlm, least, noPrice, needs, mostAt, endsAt, selling, shut },
    /** Nobody can borrow, and nobody can call a sale off either. */
    iced: (pool?.status ?? 0) > 1,
    /** What a loan costs in a year, as a part of it. */
    cost: there?.borrows,
    ...{ price, usd, listed },
    /** On Mainnet the graph and the loan go by the same price. */
    same: network === 'mainnet',
    owed: usdOf(loan.owed),
    /** Where it ends now, and how far away that is. */
    ends: endsAt(loan.down, loan.owed),
    /** That price, if Lumens could ever get there. With next to nothing owed, no fall is deep enough. */
    comes: (at: number | undefined) => (at !== undefined && price && at < price * NEVER ? undefined : at),
    /** Lumens that could come back while they owe this. */
    back:
      loan.owed > 0n
        ? sides
          ? smaller(freeDown(loan, sides, least), there ? loan.down : 0n)
          : 0n
        : loan.down,
    /** The last time Lumens cost no more than that, in the last year. `never`: they didn't. */
    lastAt: (at: number): number | 'never' | undefined => {
      const points = line.data
      if (!points?.length) return undefined
      return points.findLast(([, v]) => v <= at)?.[0] ?? 'never'
    },
    known: !!home && !!pool && (!!sides || noPrice),
    /** Not known, and nothing answers. */
    silent: (!pool && q.isError) || unread,
    busy: q.isFetching || prices.isFetching,
    again: () => [void q.refetch(), void prices.refetch()],
  }
}
export type Borrowing = ReturnType<typeof useBorrowing>
