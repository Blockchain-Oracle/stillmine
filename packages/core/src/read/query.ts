/** How every surface asks for and keeps what it read. Plain settings, so core doesn't need the screen library. */
import { type NetworkId, TIME } from '../config/index.ts'
import { hasOwnServers, placeOf } from '../reach.ts'
import type { OurServer } from '../server/index.ts'
import { newerHistory } from './arrivals.ts'
import { type History, type Home, readHistory, readHome } from './home.ts'
import { type Account, newer, ReadError, readAccount } from './index.ts'
import { type Point, readChart, readWorth, realCoin, type Span } from './price.ts'
import { sure } from './sure.ts'

/** Change this when the shape of a saved answer changes. Old ones are then dropped, not misread. */
export const SAVED_SHAPE = '6'

export const QUERY_DEFAULTS = {
  queries: {
    staleTime: TIME.block,
    // Saved answers never expire: after a month away, the last known balance still shows at once, with its time.
    gcTime: Number.POSITIVE_INFINITY,
    refetchInterval: TIME.refresh,
    // "Refused" won't change by asking again. A busy or missing network might.
    retry: (n: number, e: Error) => n < 3 && !(e instanceof ReadError && e.problem === 'refused'),
  },
}

/** One name for every saved answer: network, address, thing. Nothing is ever shared between networks. */
export const accountQuery = (network: NetworkId, address: string) => ({
  queryKey: [network, address, 'account'] as const,
  queryFn: ({ signal }: { signal: AbortSignal }) => readAccount(placeOf(network), address, signal),
  enabled: address.length > 0,
  structuralSharing: (before: unknown, now: unknown) => newer(before as Account | undefined, now as Account),
})

/**
 * Home's one question. Our server's answer comes first; without it, the wallet reads Stellar itself. Someone with a
 * server of their own asks that one, and ours hears nothing. When ours says there's more money than `known`, Stellar
 * is asked before it's shown.
 */
export const homeQuery = (
  server: OurServer,
  network: NetworkId,
  address: string,
  known: () => Home | undefined,
) => ({
  queryKey: [network, address, 'home'] as const,
  queryFn: async ({ signal }: { signal: AbortSignal }) => {
    const place = placeOf(network)
    if (hasOwnServers(network)) return readHome(place, address, signal)
    const before = known()
    const read = () => readAccount(place, address, signal)
    // Asked at the same time when there's nothing to compare with, so the first look doesn't take longer.
    let early = before ? undefined : read().catch(() => undefined)
    let now: Home
    try {
      now = await server.home(network, address, before?.block ?? 0, signal)
    } catch (e) {
      if (signal.aborted) throw e
      return readHome(place, address, signal)
    }
    const checked = await sure(before, now, {
      account: async () => {
        const first = await early
        early = undefined
        return first ?? read()
      },
      came: async (since) => (await import('./came.ts')).cameSince(place, address, since),
      record: () => readHistory(place, address, undefined, signal),
    })
    return { ...checked, read: Date.now() }
  },
  structuralSharing: (before: unknown, now: unknown) => {
    const [a, b] = [before as Home | undefined, now as Home]
    // A history that couldn't be read this time doesn't wipe the one we have.
    const history = a?.address === b.address ? newerHistory(a.history, b.history, Date.now()) : b.history
    return newer(a, { ...b, history })
  },
})

/** Our server's answer is shared by everyone who asks. Without it, or with a server of their own, straight from the market. */
const shared = <T>(network: NetworkId, ours: () => Promise<T>, alone: () => Promise<T>) =>
  hasOwnServers(network) ? alone() : ours().catch(alone)
/** A coin's line. Empty when nobody trades it. */
export const chartOf = (
  server: OurServer,
  network: NetworkId,
  coin: string,
  span: Span,
  signal?: AbortSignal,
) => {
  const real = realCoin(network, coin)
  if (!real) return Promise.resolve<Point[]>([])
  return shared(
    network,
    () => server.chart(network, coin, span, signal),
    () => readChart(real, span, signal),
  )
}
/** What one coin was worth on that day, in dollars. */
export const worthOn = (server: OurServer, network: NetworkId, coin: string, at: number) => {
  const real = realCoin(network, coin)
  if (!real) return Promise.resolve(undefined)
  return shared(
    network,
    () => server.worth(network, coin, at),
    () => readWorth(real, at),
  )
}

/** Older pages of the history, after the one Home brought. */
export const olderHistory = (
  server: OurServer,
  network: NetworkId,
  address: string,
  before?: string,
  signal?: AbortSignal,
) =>
  hasOwnServers(network)
    ? readHistory(placeOf(network), address, before, signal)
    : server
        .history(network, address, before, signal)
        .catch(() => readHistory(placeOf(network), address, before, signal))

/** Everything back to a day, page after page, for a file. `tell` hears how far it is. */
export async function historySince(
  server: OurServer,
  network: NetworkId,
  address: string,
  since: number,
  tell: (rows: number) => void,
  signal?: AbortSignal,
): Promise<History['rows']> {
  const rows: History['rows'] = []
  let before: string | undefined
  do {
    const page = await olderHistory(server, network, address, before, signal)
    rows.push(...page.rows)
    before = page.more
    tell(rows.length)
  } while (before && (rows.at(-1)?.at ?? 0) >= since && !signal?.aborted)
  return rows.filter((r) => r.at >= since)
}
