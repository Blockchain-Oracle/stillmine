/** What comes out of the other side for what's typed, whichever way it goes. One answer for all three, so the card has one face. */
import { toCircle, toStellar, whole } from '@stillmine/core/across/circle'
import type { OtherId } from '@stillmine/core/config'
import { ACROSS } from '@stillmine/core/config/others'
import { useQuery } from '@tanstack/react-query'
import { feeQuery, isSoon, wayQuery, whoQuery } from '../across/says.ts'
import { usePaused, useSaved } from '../bindings.tsx'
import { useLost, useRoute } from './says.ts'
import type { Sides } from './sides.ts'

/** One of a coin, to say what it costs before anything is typed. */
const ONE = 10_000_000n
/** It buys so little of a dear coin that the price would be a rounded one. A thousand of it says it right. */
const COARSE = 10_000n
/** Nothing is asked while they're still typing. */
const PAUSE = 300

export interface Quote {
  /** For what's on screen. While a newer answer is on its way, about that much. */
  gets?: bigint
  /** It's the answer for the very amount on screen. */
  sure: boolean
  asks: boolean
  /** Nobody trades these two. */
  none?: boolean
  failed: boolean
  again: () => void
  /** What the bridge keeps, in dollars. */
  fee?: bigint
  /** Seconds, and not minutes. */
  soon?: boolean
  /** One of the first in the second, before anything is typed. */
  one?: { gives: bigint; gets: bigint }
  /** The part of their money that a poor price takes. */
  lost?: number
  tells?: 'says' | 'asks'
  /** The bridge takes all of it. */
  eaten?: boolean
}

function useSwapped({ give, get }: Sides, units: bigint, on: boolean): Quote {
  const asked = usePaused(units || ONE, PAUSE)
  const q = useRoute(give.coin, get.coin, on ? asked : undefined)
  const price = q.data ?? undefined
  const coarse = on && !units && !!price && price.gets < COARSE
  const finer = useRoute(give.coin, get.coin, coarse ? 1_000n * ONE : undefined).data
  const sure = !!price && price.gives === units
  const { lost, tells } = useLost(give.coin, get.coin, on && sure ? price : undefined)
  return {
    ...(price && units && { gets: (units * price.gets) / price.gives }),
    ...{ sure, asks: q.isFetching, none: q.data === null && asked === units, failed: q.isError },
    ...{ again: () => void q.refetch(), soon: true, lost, tells },
    ...(price && { one: (coarse && finer) || price }),
  }
}
function useLeaving(there: OtherId | undefined, to: string | undefined, typed: bigint): Quote {
  const { network } = useSaved()
  const at = there ?? 'base'
  const who = useQuery({ ...whoQuery(network, at, to ?? ''), enabled: !!there && !!to && at === 'solana' })
  const costs = useQuery({
    ...feeQuery(network, at, who.data),
    // Before there's an address, it's what most people pay.
    enabled: !!there && (at !== 'solana' || !to || !!who.data),
  })
  const fee = costs.data
  // The seventh place would stay behind.
  const units = whole(typed)
  const eaten = !!units && fee !== undefined && units <= fee
  return {
    ...(units && fee !== undefined && !eaten && { gets: units - fee }),
    ...{ sure: fee !== undefined, asks: costs.isFetching, failed: costs.isError || who.isError, eaten },
    ...{ again: () => [who.isError && void who.refetch(), void costs.refetch()], soon: true },
    ...(fee !== undefined && { fee }),
  }
}
function useComing(from: OtherId | undefined, typed: bigint): Quote {
  const { network } = useSaved()
  const units = toCircle(typed)
  // biome-ignore lint/complexity/useMathMinMax: Math.max can't take a bigint
  const asked = usePaused(units < ACROSS.least ? ACROSS.least : units, PAUSE)
  const way = useQuery({ ...wayQuery(network, from ?? 'base', asked), enabled: !!from })
  const known = way.data
  return {
    ...(known && units >= ACROSS.least && { gets: toStellar(units - known.most) }),
    ...{ sure: !!known && asked === units, asks: way.isFetching, failed: way.isError },
    ...{ again: () => void way.refetch(), soon: !!known && !!from && isSoon(from, known.quick) },
    ...(known && { fee: toStellar(known.most) }),
  }
}

export function useQuote(sides: Sides, units: bigint, to?: string): Quote {
  const [from, there] = [sides.give.at, sides.get.at].map((p) => (p === 'stellar' ? undefined : p))
  const swapped = useSwapped(sides, units, !from && !there)
  const leaving = useLeaving(there, to, units)
  const coming = useComing(from, units)
  return from ? coming : there ? leaving : swapped
}
