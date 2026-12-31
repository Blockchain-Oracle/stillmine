/**
 * Where things hang on a line: every finished trade as long as the money it made or lost, and every swap of the last
 * hour with the face of whoever made it. Only sums here, so the website and the phone draw the same.
 */
import type { Lately } from '@stillmine/core/social'

const between = (n: number, least: number, most: number) => Math.max(least, Math.min(most, n))

export interface Thread {
  /** Which one of the list it is. */
  i: number
  x: number
  y: number
  up: boolean
  d: string
  /** Not finished yet. */
  open?: boolean
}
export interface Hung {
  threads: Thread[]
  zero: number
  thick: number
}
interface HangOf {
  /** What each brought, in cents, the oldest first. */
  won: readonly number[]
  /** Those that aren't finished stand at the end. */
  open?: readonly number[]
  wide: number
  tall: number
  pad?: number
  thick?: number
  /** Where each stands along the line, from 0 to 1. One beside the other, otherwise. */
  at?: readonly number[]
}
/** The shortest a thread is, so one that ended even can still be seen. */
const [SHORT, SHORT_OPEN] = [2.5, 4]
/** One scale for one person, up and down, so a lucky trade looks like one. */
export function hangThreads({ won, open = [], wide, tall, pad = 2, thick, at }: HangOf): Hung {
  const best = Math.max(0, ...won, ...open)
  const worst = Math.max(0, ...won.map((v) => -v), ...open.map((v) => -v))
  const room = tall - pad * 2
  const zero = pad + room * between(best / (best + worst || 1), 0.3, 0.72)
  // Only wins, or only losses, and just the one side says how long a thread can be.
  const each = Math.min(
    best ? (zero - pad) / best : Number.POSITIVE_INFINITY,
    worst ? (tall - pad - zero) / worst : Number.POSITIVE_INFINITY,
  )
  const is = (v: number, i: number, x: number, short: number): Thread => {
    const down = v < 0
    const far = Math.max(short, v ? Math.abs(v) * each : 0) * (down ? 1 : -1)
    // With room for it, a thread isn't straight.
    const bend = at ? Math.min(4, Math.abs(far) * 0.05) : 0
    return { ...{ i, x, y: zero + far, up: !down }, d: threadTo(x, zero, far, bend) }
  }
  return {
    zero,
    thick: thick ?? Math.min(3, (wide / Math.max(1, won.length)) * 0.56),
    threads: [
      ...won.map((v, i) => {
        const x = at
          ? 6 + (wide - 26) * between(at[i] ?? 0, 0, 1)
          : pad + ((i + 0.5) / won.length) * (wide - pad * 2)
        return is(v, i, x, SHORT)
      }),
      ...open.map((v, i) => ({ ...is(v, won.length + i, wide - 8 - i * 9, SHORT_OPEN), open: true })),
    ],
  }
}
const f = (n: number) => n.toFixed(1)
export const threadTo = (x: number, from: number, far: number, bend: number) =>
  bend
    ? `M${f(x)} ${f(from)}C${f(x + bend)} ${f(from + far * 0.33)} ${f(x - bend)} ${f(from + far * 0.66)} ${f(x)} ${f(from + far)}`
    : `M${f(x)} ${f(from)}L${f(x)} ${f(from + far)}`

/* ---- One swap after another ---- */
export interface Swung {
  zero: number
  /** How large the coin at the end of each is. Nothing: there's no room for one, and it's a dot. */
  r: number
  all: { i: number; x: number; y: number; d: string }[]
}
/** `size`: how much each was, above zero when it was bought. */
export function hangSwaps(size: readonly number[], wide: number, tall: number): Swung {
  const many = size.length
  const r = many <= 12 ? 13 : many <= 20 && wide > 300 ? 9 : 0
  const best = Math.max(0, ...size)
  const worst = Math.max(0, ...size.map((v) => -v))
  const pad = r * 2 + 6
  const room = tall - pad * 2
  const zero = best && worst ? pad + room * between(best / (best + worst), 0.16, 0.84) : best ? tall - 14 : 14
  const each = Math.min(best ? (zero - pad) / best : 1e9, worst ? (tall - pad - zero) / worst : 1e9)
  return {
    ...{ zero, r },
    all: size.map((v, i) => {
      const x = 20 + (wide - 40) * (many === 1 ? 0.5 : i / (many - 1))
      const far = (v < 0 ? 1 : -1) * Math.max(9, Math.abs(v) * each)
      return { i, x, y: zero + far, d: threadTo(x, zero, far, Math.min(3, Math.abs(far) * 0.05)) }
    }),
  }
}
/** Ten times as much money is one step longer. */
export const sizeOf = (s: Pick<Lately, 'bought' | 'usd'>) => (s.bought ? 1 : -1) * (tens(s.usd) + 0.5)

/* ---- The last hour ---- */
export interface Place {
  x: number
  /** How long its thread is. */
  long: number
  /** Of the face. Nothing: there was no room for one, and it's a dot. */
  r: number
  up: boolean
}
export interface Hour {
  zero: number
  all: (Place & { of: Lately })[]
}
export interface HourOf {
  list: readonly Lately[]
  wide: number
  tall: number
  /** In seconds. */
  now: number
  /** Most faces there's room for. */
  most: number
  /** Where each one hung before. The place stays theirs until the window or what's shown changes. */
  kept: Map<string, Place>
  /** The same as when `kept` was begun. */
  zero?: number | undefined
}
export const HOUR = 3_600
const SIDE = 20
/** Between a face, with the coin on it, and the edge. */
const EDGE = 7
const [SMALL, LARGE] = [11.5, 25]
const TRIES = 40
/** How much larger than ten dollars, in tens. */
const tens = (usd: number) => Math.log10(Math.max(10, usd) / 10)

export function hangHour({ list, wide, tall, now, most, kept, zero: was }: HourOf): Hour {
  const far = (bought: boolean) =>
    Math.log10(Math.max(20, ...list.filter((s) => s.bought === bought).map((s) => s.usd)) / 10) + 0.55
  const zero = was ?? Math.round(tall * between(far(true) / (far(true) + far(false)), 0.36, 0.64))
  /** No face is cut off by the edge, also when it's as large as they get. */
  const xOf = (s: Lately, r: number) =>
    between(SIDE + (wide - SIDE * 2 - 6) * (1 - (now - s.at) / HOUR), r + EDGE, wide - r - EDGE)
  const order = [...list].sort((a, b) => b.usd - a.usd)
  const top = Math.max(1, tens(order[0]?.usd ?? 100))
  const all: Hour['all'] = []
  let faces = 0
  for (const of of order) {
    const p = kept.get(of.id)
    if (!p) continue
    p.x = xOf(of, p.r)
    if (p.r) faces++
    all.push({ of, ...p })
  }
  // The biggest pick their place first, and nobody lies on anybody.
  for (const of of order) {
    if (kept.has(of.id)) continue
    const [up, big] = [of.bought, tens(of.usd)]
    const room = up ? zero : tall - zero
    let p: Place | undefined
    if (faces < most) {
      const r = between(SMALL + big * 5.5, SMALL, LARGE)
      const x = xOf(of, r)
      const end = room - r * 2
      const want = between(22 + (big / top) ** 1.15 * (end - 26), 18, end - 3)
      const free = (long: number) =>
        all.every((o) => {
          if (o.up !== up) return true
          const away = Math.abs(o.x - x)
          if (!o.r) return away > r + 3 || o.long + 8 < long
          const crosses = (away < o.r + 1 && o.long < long) || (away < r + 1 && o.long > long)
          return !crosses && Math.hypot(away, o.long + o.r - long - r) >= o.r + r + 4
        })
      for (let k = 0; k < TRIES && !p; k++) {
        const long = want + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 5
        if (long >= 13 && long <= end - 2 && free(long)) p = { x, long, r, up }
      }
      if (p) faces++
    }
    p ??= { x: xOf(of, 0), long: between(9 + big * 9, 9, 24), r: 0, up }
    kept.set(of.id, p)
    all.push({ of, ...p })
  }
  for (const id of kept.keys()) if (!list.some((s) => s.id === id)) kept.delete(id)
  return { zero, all: all.sort((a, b) => a.x - b.x) }
}
