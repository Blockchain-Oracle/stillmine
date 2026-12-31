/** Rounds of Up or Down as the contract has them, from Stellar itself. Our server's word only fills in what's between. */
import { type Network, ROUND, ROUNDS } from '../config/index.ts'
import type { Plain } from '../read/plain.ts'
import { type Named, type Recorded, readRecords, record } from '../read/records.ts'
import { isRound, type Round, roundName, type Sides, type Went } from './check.ts'

/** What a round holds. The two prices are in dollars, and there only once Stellar has decided. */
export interface Pot extends Sides {
  went?: Went
  from?: number
  to?: number
}
/** Somebody's money in one round, and that round. */
export interface In {
  round: Round
  stake: Sides
  pot: Pot
}

/** Reflector's prices have fourteen places. */
export const dollarsOf = (price: bigint) => Number(price / 1_000_000n) / 1e8
const WENT: (Went | undefined)[] = [undefined, 'up', 'down', 'back']

const named = (r: Round): Named[] => [r.coin, { u32: r.minutes }, { u64: r.start }]
const slot = {
  pot: (r: Round): Named[] => ['Pot', named(r)],
  stake: (r: Round, who: string): Named[] => ['Stake', named(r), { who }],
  list: (who: string): Named[] => ['In', { who }],
  unpaid: (who: string): Named[] => ['Unpaid', { who }],
  price: (coin: string, at: number): Named[] => ['Price', coin, { u64: at }],
}

const roundOf = (said: Plain): Round | undefined => {
  const [coin, minutes, start] = (said ?? []) as [string, number, bigint]
  const round = { coin, minutes, start: Number(start) } as Round
  return isRound(round) ? round : undefined
}
const potOf = (said: Plain): Pot => {
  const p = said as { up: bigint; down: bigint; went: number; from: bigint; to: bigint }
  const went = WENT[p.went]
  return {
    ...{ up: p.up, down: p.down },
    ...(went && { went }),
    ...(p.from && { from: dollarsOf(p.from) }),
    ...(p.to && { to: dollarsOf(p.to) }),
  }
}
const theirs = (all: Recorded[], word: string) =>
  all
    .filter((x) => Array.isArray(x.name) && x.name[0] === word)
    .map((x) => [x.name as Plain[], x.says] as const)

/** What's in these rounds. One nobody has bet on is empty. */
export async function readPots(network: Network, rounds: Round[], signal?: AbortSignal): Promise<Pot[]> {
  const its = ROUNDS[network.id]
  if (!its || !rounds.length) return rounds.map(() => ({ up: 0n, down: 0n }))
  const { records } = await readRecords(
    network,
    rounds.map((r) => record(its.at, slot.pot(r))),
    signal,
  )
  const found = new Map(
    theirs(records, 'Pot').flatMap(([[, of], says]) => {
      const round = roundOf(of)
      return round ? [[roundName(round), potOf(says)]] : []
    }),
  )
  return rounds.map((r) => found.get(roundName(r)) ?? { up: 0n, down: 0n })
}

/**
 * Everything somebody has in rounds, found by who they are, so it's the same on any of their devices. `unpaid`: what
 * their address couldn't take. In two questions: which rounds, and then all of them at once.
 */
export async function readMine(
  network: Network,
  { guard, owner }: { guard: string; owner: string },
  signal?: AbortSignal,
): Promise<{ rounds: In[]; unpaid: bigint; block: number }> {
  const its = ROUNDS[network.id]
  if (!its) return { rounds: [], unpaid: 0n, block: 0 }
  const first = await readRecords(
    network,
    [record(its.at, slot.list(guard)), record(its.at, slot.unpaid(owner))],
    signal,
  )
  const list = (theirs(first.records, 'In')[0]?.[1] ?? []) as Plain[]
  const unpaid = (theirs(first.records, 'Unpaid')[0]?.[1] ?? 0n) as bigint
  const rounds = list.flatMap((x) => roundOf(x) ?? []).slice(0, ROUND.open)
  if (!rounds.length) return { rounds: [], unpaid, block: first.block }
  const { records, block } = await readRecords(
    network,
    rounds.flatMap((r) => [record(its.at, slot.pot(r)), record(its.at, slot.stake(r, guard))]),
    signal,
  )
  const [pots, stakes] = (['Pot', 'Stake'] as const).map(
    (word) =>
      new Map(
        theirs(records, word).flatMap(([[, of], says]) => {
          const round = roundOf(of)
          return round ? [[roundName(round), says] as const] : []
        }),
      ),
  ) as [Map<string, Plain>, Map<string, Plain>]
  return {
    ...{ unpaid, block },
    rounds: rounds.flatMap((round) => {
      const [pot, stake] = [pots.get(roundName(round)), stakes.get(roundName(round))]
      // Paid between the two questions.
      if (!pot || !stake) return []
      const { up, down } = stake as { up: bigint; down: bigint }
      return [{ round, stake: { up, down }, pot: potOf(pot) }]
    }),
  }
}

/** A public price somebody wrote down in the contract. */
export async function readMarks(network: Network, coin: string, times: number[], signal?: AbortSignal) {
  const its = ROUNDS[network.id]
  if (!its || !times.length) return []
  const { records } = await readRecords(
    network,
    times.map((t) => record(its.at, slot.price(coin, t))),
    signal,
  )
  return theirs(records, 'Price').map(([[, , at], says]) => ({
    at: Number(at as bigint),
    usd: dollarsOf(says as bigint),
  }))
}
