/** How every surface asks for and keeps what it read. Plain settings, so core doesn't need the screen library. */
import { NETWORKS, type NetworkId, TIME } from '../config/index.ts'
import type { OurServer } from '../server/index.ts'
import { newerHistory } from './arrivals.ts'
import { type Home, readHistory, readHome } from './home.ts'
import { type Account, newer, ReadError, readAccount } from './index.ts'

/** Change this when the shape of a saved answer changes. Old ones are then dropped, not misread. */
export const SAVED_SHAPE = '4'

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
  queryFn: ({ signal }: { signal: AbortSignal }) => readAccount(NETWORKS[network], address, signal),
  enabled: address.length > 0,
  structuralSharing: (before: unknown, now: unknown) => newer(before as Account | undefined, now as Account),
})

/** Home's one question. Our server's answer comes first; without it, the wallet reads Stellar itself. */
export const homeQuery = (server: OurServer, network: NetworkId, address: string, known?: () => number) => ({
  queryKey: [network, address, 'home'] as const,
  queryFn: ({ signal }: { signal: AbortSignal }) =>
    server.home(network, address, known?.(), signal).catch((e) => {
      if (signal.aborted) throw e
      return readHome(NETWORKS[network], address, signal)
    }),
  structuralSharing: (before: unknown, now: unknown) => {
    const [a, b] = [before as Home | undefined, now as Home]
    // A history that couldn't be read this time doesn't wipe the one we have.
    const history = a?.address === b.address ? newerHistory(a.history, b.history, Date.now()) : b.history
    return newer(a, { ...b, history })
  },
})

/** Older pages of the history, after the one Home brought. */
export const olderHistory = (
  server: OurServer,
  network: NetworkId,
  address: string,
  before: string,
  signal?: AbortSignal,
) =>
  server
    .history(network, address, before, signal)
    .catch(() => readHistory(NETWORKS[network], address, before, signal))
