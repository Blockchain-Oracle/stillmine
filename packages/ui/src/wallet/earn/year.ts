/**
 * What their money has earned, week by week, and what it brings from here on. Behind them it ends at Stellar's own number:
 * what's there now, less what they put in. Between the first day and today that's laid down by how much was in there, and
 * for how long. Ahead it's today's rate, without anything on top of what was added.
 */
import type { VaultId } from '@stillmine/core/config'
import { inThere, lentIn, type Moves } from '@stillmine/core/read/moves'
import { usdOf } from '../rounds/slips.ts'
import type { Place } from './places.ts'

const [DAY, YEAR] = [86_400_000, 365 * 86_400_000]
export const WEEK = 7 * DAY
/** As many bars as a year has weeks. */
export const WEEKS = 52
/** Behind them there are never more than this, so what comes has its room. */
const MOST = 30

/** What lay in one of them, step by step: from this moment on it was so much. The oldest first. */
type Steps = [at: number, units: number][]
function stepsOf({ list }: Moves, coin: string, guard: string, vault: VaultId | undefined, since: number) {
  const steps: Steps = []
  let units = 0
  for (const m of [...list].reverse()) {
    if (m.at < since || m.within !== guard || m.vault !== vault) continue
    if (m.does !== 'lend' && m.does !== 'take-out') continue
    const by = inThere(m).find(([c]) => c === coin)?.[1]
    if (!by) continue
    units = Math.max(0, units + Number(by))
    steps.push([m.at, units])
  }
  return steps
}
/** So much, for so long: up to that moment. */
const area = (steps: Steps, to: number) =>
  steps.reduce((sum, [at, units], i) => {
    const until = Math.min(to, steps[i + 1]?.[0] ?? to)
    return until > at ? sum + units * (until - at) : sum
  }, 0)

export interface Year {
  /** In dollars, up to now. Below zero when it lost. */
  earned: number
  /** In dollars, a year, at today's rates. */
  brings: number
  /** What it has earned by then, or will have. */
  by: (at: number) => number
  /** When the first of it went in, and all the times something did. */
  since: number
  puts: readonly number[]
  /** For one of them alone. */
  each: ReadonlyMap<string, number>
}

/** Nothing, when Stellar's record of them isn't here from the first day: then nobody can say what it earned. */
export function yearOf(
  places: readonly Place[],
  moves: Moves | undefined,
  guard: string,
  now: number,
): Year | undefined {
  const theirs = places.filter((p) => p.how === 'pool' || p.how === 'vault')
  const brings = places.reduce((sum, p) => sum + p.worth * Math.max(0, p.rate ?? 0), 0)
  if (!theirs.length || !moves?.opened) return undefined
  const all = theirs.map((p) => {
    const vault = p.how === 'vault' ? (p.id as VaultId) : undefined
    const put = lentIn(moves, p.coin, guard, vault)
    if (!put) return undefined
    const steps = stepsOf(moves, p.coin, guard, vault, put.since)
    const earned = usdOf(p.units - put.units) * (p.usd ?? 0)
    const whole = area(steps, now)
    const part = (at: number) => (whole > 0 ? area(steps, at) / whole : 1)
    return { ...put, id: p.id, steps, earned, part }
  })
  if (all.some((x) => !x)) return undefined
  const known = all as NonNullable<(typeof all)[number]>[]
  const earned = known.reduce((sum, x) => sum + x.earned, 0)
  return {
    ...{ earned, brings },
    since: Math.min(...known.map((x) => x.since)),
    puts: known.flatMap((x) => x.steps.flatMap(([at, u], i) => (u > (x.steps[i - 1]?.[1] ?? 0) ? [at] : []))),
    each: new Map(known.map((x) => [x.id, x.earned])),
    by: (at) =>
      at >= now
        ? earned + (brings * (at - now)) / YEAR
        : known.reduce((sum, x) => sum + x.earned * x.part(at), 0),
  }
}
/** How many of the bars are behind them, this week's too. */
export const pastOf = (since: number, now: number) =>
  Math.min(MOST, Math.max(1, 1 + Math.floor((now - since) / WEEK)))
/** The end of the week a bar stands for. */
export const weekAt = (k: number, past: number, now: number) => now + (k - past + 1) * WEEK
