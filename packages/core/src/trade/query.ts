/** How a page asks for somebody's open trades. Stellar's own records say it, never our server. */
import { type NetworkId, NOETHER, POCKETS, ZENEX } from '../config/index.ts'
import { placeOf } from '../reach.ts'
import { pocketOn } from '../read/pocket.ts'
import type { Trades } from './read.ts'

/** Milliseconds between two looks while one is open. Its worth moves with the price in between. */
const LOOKS = 10_000
const IDLE = 60_000
/** A node can be a block or two behind the one that took their approval. */
const CATCHES_UP = 1_000

export const hasTrades = (network: NetworkId) => !!(NOETHER[network] || ZENEX[network] || POCKETS[network])

/** Somebody without a wallet here has no trades. The market itself stands in for them, so it still says whether it's open. */
export const nobodyAt = (network: NetworkId) => (NOETHER[network] ?? ZENEX[network])?.market ?? ''

/** `since`: the block their last change to one landed in. An answer from before that doesn't count. */
export const tradesQuery = (network: NetworkId, owner: string, guard: string, since = 0) => ({
  queryKey: [network, owner, 'trades'] as const,
  // Read when it's asked for: Home stands without it.
  queryFn: async ({ signal }: { signal: AbortSignal }) => {
    const { readTrades } = await import('./read.ts')
    const pocket = guard === nobodyAt(network) ? undefined : pocketOn(network, { owner, guard })
    return readTrades(placeOf(network), { guard, ...(pocket && { pocket }) }, signal)
  },
  enabled: !!guard && hasTrades(network),
  refetchInterval: ({ state: { data } }: { state: { data?: Trades } }) =>
    (data?.block ?? 0) < since || data?.waiting?.some((w) => w.until >= data.block)
      ? CATCHES_UP
      : data?.open.length || data?.waiting?.length
        ? LOOKS
        : IDLE,
  structuralSharing: (before: unknown, now: unknown) => {
    const [a, b] = [before as Trades | undefined, now as Trades]
    return a && a.block > b.block ? a : b
  },
})
