/** How a round's page asks Stellar for what's in one, and for what somebody has in all of them. */
import { type NetworkId, ROUNDS } from '../config/index.ts'
import type { Bet } from '../flow/action.ts'
import { placeOf } from '../reach.ts'
import { type Round, roundName } from './check.ts'
import type { In, Pot, readMine } from './read.ts'

/** Milliseconds between two looks at a round nobody tells us about. */
const LOOKS = 10_000
/** Fetched when it's asked for: Home stands without it. */
const reads = () => import('./read.ts')

/** So many rounds that ended are kept beside the open ones. */
const ENDED = 6

export type Mine = Awaited<ReturnType<typeof readMine>> & {
  /** Paid since this device last looked, the newest first. Their history says the same, but only once it's read. */
  ended?: In[]
}

/** `told`: our server says it as it happens, so this is only for the day it's silently wrong. */
export const potQuery = (network: NetworkId, round: Round, told: boolean) => ({
  queryKey: [network, 'round', roundName(round)] as const,
  queryFn: async ({ signal }: { signal: AbortSignal }) =>
    (await (await reads()).readPots(placeOf(network), [round], signal))[0] as Pot,
  // What's decided stays that way.
  staleTime: ({ state }: { state: { data?: Pot } }) => (state.data?.went ? Number.POSITIVE_INFINITY : 2_000),
  refetchInterval: ({ state }: { state: { data?: Pot } }) =>
    state.data?.went ? (false as const) : told ? 3 * LOOKS : LOOKS,
  meta: { passing: true },
})

interface Asks {
  signal: AbortSignal
  queryKey: readonly unknown[]
  /** Where the last answer is. */
  client: { getQueryData<T>(key: readonly unknown[]): T | undefined }
}

/** Every round their money is in, and what their address couldn't take. */
export const mineQuery = (network: NetworkId, owner: string, guard: string) => ({
  queryKey: [network, owner, 'rounds'] as const,
  queryFn: async ({ signal, client, queryKey }: Asks): Promise<Mine> => {
    const { readMine, readPots } = await reads()
    const now = await readMine(placeOf(network), { guard, owner }, signal)
    const was = client.getQueryData<Mine>(queryKey)
    // Whoever is paid isn't on the list anymore, and how it went stays written down.
    const open = new Set(now.rounds.map((x) => roundName(x.round)))
    const gone =
      now.block < (was?.block ?? 0) ? [] : (was?.rounds ?? []).filter((x) => !open.has(roundName(x.round)))
    if (!gone.length) return { ...now, ...(was?.ended && { ended: was.ended }) }
    const pots = await readPots(
      placeOf(network),
      gone.map((x) => x.round),
      signal,
    )
    const over = gone.flatMap((x, i) => (pots[i]?.went ? [{ ...x, pot: pots[i] }] : []))
    return { ...now, ended: [...over, ...(was?.ended ?? [])].slice(0, ENDED) }
  },
  enabled: !!guard && !!ROUNDS[network],
  // A bet that just went in shows at once, and an answer from before it doesn't take it out again.
  structuralSharing: (before: unknown, now: unknown) => {
    const [a, b] = [before as Mine | undefined, now as Mine]
    return a && a.block > b.block ? a : b
  },
})

/** The same, with a bet that's in since that block. */
export function withBet(m: Mine, { round, side, puts }: Bet, block: number): Mine {
  if (m.block >= block) return m
  const [name, more] = [roundName(round), BigInt(puts)]
  const none = { up: 0n, down: 0n }
  const was = m.rounds.find((x) => roundName(x.round) === name) ?? { round, stake: none, pot: none }
  const now = {
    ...was,
    stake: { ...was.stake, [side]: was.stake[side] + more },
    pot: { ...was.pot, [side]: was.pot[side] + more },
  }
  return { ...m, block, rounds: [...m.rounds.filter((x) => x !== was), now] }
}
