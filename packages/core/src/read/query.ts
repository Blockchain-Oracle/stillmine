/** How every surface asks for and keeps what it read. Plain settings, so core doesn't need the screen library. */
import { NETWORKS, type NetworkId, TIME } from '../config/index.ts'
import { type Account, newer, ReadError, readAccount } from './index.ts'

/** Change this when the shape of a saved answer changes. Old ones are then dropped, not misread. */
export const SAVED_SHAPE = '1'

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
