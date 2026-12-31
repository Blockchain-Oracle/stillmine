/** Tickets: everything they put on one side of one round, and what came of it. Worked out from Stellar's own numbers. */
import { fromUnits, toUnits } from '@stillmine/core/money'
import type { Row } from '@stillmine/core/read/rows'
import {
  endsAt,
  gets,
  isAlone,
  type Round,
  roundIn,
  roundName,
  type Side,
  type Sides,
} from '@stillmine/core/rounds/check'
import type { Mine } from '@stillmine/core/rounds/query'
import type { Pot } from '@stillmine/core/rounds/read'

export interface Slip {
  key: string
  round: Round
  side: Side
  put: bigint
  pot: Pot
  /** `in`: the money is still in the round. */
  is: 'in' | 'won' | 'lost' | 'back'
  /** What came of it, or what it would bring as things stand. */
  got: bigint
  /** Its public record: what was paid, or else the bet itself. */
  hash?: string | undefined
  /** When that was. */
  at?: number | undefined
}

export const slipKey = (r: Round, side: Side) => `${roundName(r)}~${side}`
const SIDES: readonly Side[] = ['up', 'down']

/** What one side of it came to. */
function cameOf(pot: Pot, put: bigint, side: Side): Pick<Slip, 'is' | 'got'> {
  if (pot.went === 'back' || isAlone(pot)) return { is: 'back', got: put }
  return pot.went === side ? { is: 'won', got: gets(pot, put, side) } : { is: 'lost', got: 0n }
}

const larger = (a: bigint, b: bigint) => (a > b ? a : b)
/** Both sides of a round as somebody knows them who has something in it. */
export const most = (a: Sides, b: Sides): Sides => ({
  up: larger(a.up, b.up),
  down: larger(a.down, b.down),
})
/** The same one with what's known about its round by now. Decided and paid is one step, so its result is there at once. */
export function asOf(slip: Slip, is: Sides & Pick<Pot, 'went' | 'from' | 'to'>): Slip {
  if (slip.is !== 'in') return slip
  const { put, side } = slip
  const pot = { ...slip.pot, ...most(slip.pot, is), from: is.from, to: is.to, went: is.went ?? slip.pot.went }
  const came = pot.went ? cameOf(pot, put, side) : { got: isAlone(pot) ? put : gets(pot, put, side) }
  return { ...slip, pot, ...came }
}

/** Rounds in their history whose money isn't in them anymore. What they held is asked of Stellar. */
export function overOf(mine: Mine | undefined, rows: readonly Row[]): Round[] {
  const open = new Set(mine?.rounds.map((x) => roundName(x.round)))
  const names = new Set(rows.flatMap((r) => (r.kind === 'bet' && r.round ? [r.round.name] : [])))
  return [...names].flatMap((name) => (open.has(name) ? [] : (roundIn(name) ?? [])))
}

/** The newest round first, and Up before Down. */
export function slipsOf(
  mine: Mine | undefined,
  rows: readonly Row[],
  pots: Readonly<Record<string, Pot>>,
): Slip[] {
  const all: Slip[] = []
  const records = new Map<string, Row>()
  // The newest is first in the history, and that's the one to show.
  for (const r of rows) {
    if (!r.round) continue
    const key = r.kind === 'bet' ? `${r.round.name}~${r.round.side}` : r.round.name
    if (!records.has(key)) records.set(key, r)
  }
  const add = (round: Round, stake: Sides, pot: Pot, isIn: boolean) => {
    const paid = records.get(roundName(round))
    for (const side of SIDES) {
      const [put, key] = [stake[side], slipKey(round, side)]
      if (!put) continue
      const came = isIn
        ? { is: 'in' as const, got: isAlone(pot) ? put : gets(pot, put, side) }
        : cameOf(pot, put, side)
      const record = (came.got && !isIn ? paid : undefined) ?? records.get(key)
      all.push({ ...{ key, round, side, put, pot }, ...came, hash: record?.hash, at: record?.at })
    }
  }
  for (const { round, stake, pot } of mine?.rounds ?? []) add(round, stake, pot, true)
  for (const round of overOf(mine, rows)) {
    const pot = pots[roundName(round)]
    if (!pot?.went) continue
    const stake = { up: 0n, down: 0n }
    for (const r of rows)
      if (r.kind === 'bet' && r.round?.side && r.round.name === roundName(round))
        stake[r.round.side] += toUnits(r.round.puts ?? '0')
    add(round, stake, pot, false)
  }
  // Paid a moment ago, and their history isn't read yet.
  const has = new Set(all.map((x) => roundName(x.round)))
  for (const { round, stake, pot } of mine?.ended ?? [])
    if (!has.has(roundName(round))) add(round, stake, pot, false)
  return all.sort((a, b) => endsAt(b.round) - endsAt(a.round))
}

/** So many dollars more or less than they put in. */
export const byOf = (s: Slip) => Number(fromUnits(s.got - s.put))
export const usdOf = (units: bigint) => Number(units) / 1e7
