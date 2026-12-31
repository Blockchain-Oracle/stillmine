/**
 * The graph of a round, drawn by hand. While people bet it shows the minutes to come, up above and down below. Once it
 * runs, threads hang between the price and the one to beat, green over it and red under it. It knows no page and no
 * website, only a pen, so the phone draws the same one. Times are in seconds, prices in dollars.
 */
import { ROUND } from '@stillmine/core/config'
import {
  closesAt,
  endsAt,
  type Phase,
  type Point,
  type Round,
  roundName,
  type Side,
} from '@stillmine/core/rounds/check'
import { averageOf } from '@stillmine/core/rounds/live'
import { phaseOf } from '@stillmine/core/rounds/turns'
import type { Board, Drawing } from './board-of.ts'
import { makeThreads } from './threads.ts'

/** One candle: when it began, and its four prices. */
export type Stick = readonly [at: number, open: number, high: number, low: number, close: number]
export interface Facts {
  round: Round
  kind: 'line' | 'bars'
  /** The live line, already where the public price stands. It grows in place. */
  live: () => { points: readonly Point[]; off: number } | undefined
  /** From before the live line begins. */
  past: readonly Point[]
  bars: readonly Stick[]
  /** The public prices it began and ended with, once Stellar has them. */
  from: number | undefined
  to: number | undefined
  /** The side they're putting something on. */
  pick: Side | undefined
  /** How far the past is moved, for a round so old that the live line says nothing about it. */
  moves: number | undefined
  /** No price has come since then. */
  stopped: number | undefined
}
/** Where a finger is, for the page to say. */
export interface Seen {
  at: number
  usd: number
}
export interface Stage extends Board {
  says: (seen: Seen | undefined) => void
  /** A press on what's to come, while there's something to choose. */
  picks: (side: Side) => void
  now: () => number
  /** A price without its sign, in the money they chose, and what a dollar is in it. */
  bare: (usd: number) => string
  rate: () => number
  time: (at: number, long: number) => string
  words: () => { about: string; beat: string; ended: string; win: string; here: string }
}
export interface RoundGraph extends Drawing {
  set(facts: Partial<Facts>): void
  /** Something was said about the price. */
  wake(): void
}

/** Room over the graph, under it for the times, and beside it for the prices. */
const [TOP, FOOT] = [14, 26]
const beside = (wide: number) => (wide < 336 ? 56 : 64)
const [MINUTE, HOUR, DAY] = [60, 3_600, 86_400]
/** Seconds between two times that may be written under it. */
const GAPS = [1, 2, 5, 15, 30, 60, 120, 240, 480, 1_440].map((m) => m * MINUTE)
/** Seconds that one point of the line may stand for. */
const PARTS = [1, 2, 3, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1_800, 3_600]
/** How long a candle is for each length of a round, in minutes. */
export const STICK: Record<number, 1 | 5 | 15 | 60> = { 5: 1, 15: 1, 60: 5, 240: 15, 1440: 60 }
/** The most candles that can be seen of a round. */
const STICKS = 25
/** Milliseconds: from line to candles, and for a price or the whole view to get to where it goes. */
const [TURNS, SLIDES, MOVES] = [560, 190, 140]
/** Milliseconds between two drawings when nothing moves but the time. */
const [QUIET, PACE] = [160, 33]

const cubic = (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2)
/** A thread gives less the further it's pulled, and never crosses what it hangs between. */
const gives = (by: number, most: number) => (most <= 0 ? 0 : most * Math.tanh(by / most))

export function makeRoundGraph(on: Stage): RoundGraph {
  const { pen } = on
  const threads = makeThreads()
  let ink = on.inks()
  let [wide, high] = [0, 0]
  let f: Facts | undefined
  let view: { name: string; a: number; b: number; middle: number; half: number } | undefined
  let tip: { coin: string; usd: number } | undefined
  let turn = 0
  let glow = { x: 0, y: 0, k: 0 }
  let finger: { x: number; y: number; strong: number } | undefined
  let held: { x?: number; at?: number } | undefined
  let knocked: { name: string; usd: number } | undefined
  let [last, asked, over] = [0, false, false]
  let waits: ReturnType<typeof setTimeout> | undefined
  /** What the last drawing looked like, for whoever presses it or looks at it. */
  let seen:
    | { xOf: (at: number) => number; middle: number; now: number; phase: Phase; right: number }
    | undefined
  let points: { at: number; usd: number; x: number; y: number }[] = []
  /** What a finger can stop at: every point of the line, or how each candle closed. */
  let stops: typeof points = []

  const font = (size: number, weight = 480) => {
    pen.font = `${weight} ${size}px Geist, system-ui`
  }
  const write = (
    says: string,
    x: number,
    y: number,
    align: string,
    colour: string,
    size = 12,
    bold = 440,
  ) => {
    font(size, bold)
    pen.textAlign = align
    pen.textBaseline = 'middle'
    pen.fillStyle = colour
    pen.fillText(says, x, y)
  }
  const pill = (x: number, y: number, w: number, h: number, r: number, colour: string) => {
    pen.fillStyle = colour
    pen.beginPath()
    pen.roundRect(x, y, w, h, r)
    pen.fill()
  }
  const across = (from: number, to: number, y: number) => {
    if (to <= from) return
    pen.beginPath()
    pen.moveTo(from, y)
    pen.lineTo(to, y)
    pen.stroke()
  }
  const dot = (x: number, y: number, r: number, colour: string) => {
    pen.fillStyle = colour
    pen.beginPath()
    pen.arc(x, y, r, 0, 7)
    pen.fill()
  }

  /** From `a` on, older closing prices first and then the live line. */
  function lineOf(k: Facts, a: number): Point[] {
    const now = k.live()
    const first = now?.points[0]?.at ?? Number.POSITIVE_INFINITY
    const off = k.moves ?? now?.off ?? 0
    const all: Point[] = []
    for (const p of k.past) if (p.at >= a && p.at < first) all.push({ at: p.at, usd: p.usd + off })
    for (const p of now?.points ?? []) if (p.at >= a) all.push(p)
    return all
  }

  function draw(ms: number) {
    const k = f
    if (!k || !wide || !high) return false
    const dt = Math.min(100, Math.max(0, ms - last))
    last = ms
    const r = k.round
    const name = roundName(r)
    const now = on.now()
    const phase = phaseOf(r, now)
    const [makes, end, length] = [closesAt(r), endsAt(r), r.minutes * MINUTE]
    const bets = phase === 'bet'
    /** The part that counts has begun. */
    const runs = phase === 'runs' || phase === 'asks'
    const right = wide - beside(wide)
    const floor = high - FOOT
    const stick = (STICK[r.minutes] ?? 1) * MINUTE

    // What's in sight.
    const want = bets
      ? { a: now - (end - now) * 0.52, b: end + (end - now) * 0.012 }
      : phase === 'made'
        ? { a: makes - 40, b: r.start + Math.min(75, length * 0.2) }
        : { a: r.start - length * 0.045, b: end + length * 0.012 }
    if (k.kind === 'bars') want.a = Math.min(want.a, want.b - STICKS * stick)
    const all = lineOf(k, want.a - (want.b - want.a) * 0.1)
    const newest = all.at(-1)
    const real = k.live()?.points.at(-1)?.usd ?? newest?.usd
    pen.clearRect(0, 0, wide, high)
    pen.globalAlpha = 1
    pen.lineCap = pen.lineJoin = 'round'
    pen.setLineDash([])
    points = []
    if (real === undefined) {
      pen.strokeStyle = ink.soft
      pen.globalAlpha = 0.35
      pen.lineWidth = 2
      across(0, right, TOP + (floor - 2 * TOP) / 2)
      pen.globalAlpha = 1
      on.put('past', { x: 0, shows: 0 })
      seen = undefined
      return false
    }
    // The price goes to where it is, instead of jumping there. A round that's over has its last one.
    const near = tip?.coin === r.coin && !on.still && Math.abs(real / tip.usd - 1) < 0.004
    const usd = near && tip ? tip.usd + (real - tip.usd) * (1 - Math.exp(-dt / MOVES)) : real
    tip = { coin: r.coin, usd }
    const live = now < end
    const until = Math.min(now, k.stopped ?? now, end)
    const line = all.filter((p) => p.at <= until)
    const lastUsd = live ? usd : (line.at(-1)?.usd ?? usd)

    // The price to beat: Stellar's own, or as much of its average as there is.
    const made = k.from ?? averageOf(all, makes, Math.min(now, r.start))
    const beat = bets ? undefined : made
    const ref = beat ?? (bets ? usd : lastUsd)
    const known = runs && k.from !== undefined

    // How high and how low it goes.
    turn = on.still ? Number(k.kind === 'bars') : turn
    const goes = k.kind === 'bars' ? 1 : 0
    turn = Math.max(0, Math.min(1, turn + (goes ? 1 : -1) * (dt / TURNS)))
    const folded = cubic(turn)
    const off = k.moves ?? k.live()?.off ?? 0
    const sticks: Stick[] =
      folded > 0
        ? k.bars
            .filter(([at]) => at + stick > want.a && at < Math.min(want.b, end))
            .map(([at, o, h, l, c]) => [at, o + off, h + off, l + off, c + off])
        : []
    let [up, down] = [0, 0]
    const reach = (p: number) => {
      up = Math.max(up, p - ref)
      down = Math.max(down, ref - p)
    }
    if (k.kind === 'bars')
      for (const [, , h, l] of sticks) {
        reach(h)
        reach(l)
      }
    const counts = runs && k.kind === 'line'
    for (const p of line) if (!counts || p.at >= r.start - 1) reach(p.usd)
    if (live) reach(usd)
    if (k.to !== undefined && !live) reach(k.to)
    const usual = ROUND.coins[r.coin].moves * ref
    const least =
      usual *
      (bets
        ? Math.sqrt((want.b - want.a) / MINUTE) * 0.8
        : phase === 'made'
          ? 1.5
          : Math.sqrt(length / MINUTE) * 0.62)
    ;[up, down] = [Math.max(up * 1.18, least), Math.max(down * 1.18, least)]
    if (bets) up = down = Math.max(up, down)
    else [up, down] = [Math.max(up, down * 0.55), Math.max(down, up * 0.55)]
    const aim = { a: want.a, b: want.b, middle: ref + (up - down) / 2, half: (up + down) / 2 }
    const jumps =
      !view ||
      on.still ||
      !view.name.startsWith(`${r.coin}-`) ||
      Math.abs(view.middle / aim.middle - 1) > 0.03
    const part = 1 - Math.exp(-dt / SLIDES)
    let moves = 0
    if (jumps || !view) view = { name, ...aim }
    else {
      const scale = right / (view.b - view.a)
      for (const at of ['a', 'b'] as const) {
        const by = aim[at] - view[at]
        view[at] += by * part
        moves = Math.max(moves, Math.abs(by * scale) - 1)
      }
      for (const at of ['middle', 'half'] as const) {
        const by = aim[at] - view[at]
        view[at] += by * part
        moves = Math.max(moves, (Math.abs(by) / view.half) * floor * 0.5)
      }
      view.name = name
    }
    const { a, b, middle, half } = view
    const xOf = (at: number) => ((at - a) / (b - a)) * right
    const yOf = (p: number) => TOP + (floor - 2 * TOP) / 2 - ((p - middle) / half) * ((floor - 2 * TOP) / 2)
    const y0 = yOf(ref)
    moves = Math.max(moves, Math.abs(yOf(real) - yOf(usd)))
    seen = { xOf, middle: y0, now, phase, right }

    // The times below, and what happens at two of them.
    const marks = phase === 'made' ? [makes, r.start] : [r.start, end]
    const put: number[] = []
    pen.lineWidth = 1
    for (const at of marks) {
      const x = xOf(at)
      if (x < -2 || x > right + 4) continue
      pen.strokeStyle = ink.soft
      pen.globalAlpha = 0.28
      pen.beginPath()
      pen.moveTo(Math.round(x) + 0.5, TOP)
      pen.lineTo(Math.round(x) + 0.5, floor + 4)
      pen.stroke()
      pen.globalAlpha = 1
      const align = x < 24 ? 'left' : 'center'
      write(on.time(at, 0), align === 'left' ? Math.max(4, x) : x, floor + 14, align, ink.ink, 12.5, 520)
      put.push(x)
    }
    const gap = GAPS.find((g) => (g / (b - a)) * right > 88) ?? DAY
    const zone = new Date(a * 1_000).getTimezoneOffset() * MINUTE
    pen.globalAlpha = 0.65
    for (let at = Math.ceil((a - zone) / gap) * gap + zone; at < b; at += gap) {
      const x = xOf(at)
      if (x < 20 || x > right - 8 || put.some((q) => Math.abs(q - x) < 44)) continue
      write(on.time(at, gap), x, floor + 14, 'center', ink.soft)
    }
    pen.globalAlpha = 1

    // Threads: a new price knocks on them, and a finger lights those around it.
    if (!on.still) {
      if (finger) glow = { ...glow, x: finger.x, y: finger.y }
      glow.k += ((finger?.strong ?? 0) - glow.k) * (1 - Math.exp(-dt / (finger ? 70 : 260)))
      if (knocked?.name === name && real !== knocked.usd && runs && live) {
        const by = yOf(real) - yOf(knocked.usd)
        if (Math.abs(by) > 0.5)
          threads.knock(xOf(now) - 14, (yOf(real) + y0) / 2, Math.max(-9, Math.min(9, by)))
      }
      knocked = { name, usd: real }
      threads.step(dt)
    }

    // The price itself, one point for each pixel and a half. Which ones stays the same while the time goes on.
    const each = PARTS.find((s) => (s / (b - a)) * right >= (on.coarse ? 3 : 1.4)) ?? HOUR
    let bucket: number | undefined
    for (const p of line) {
      const x = xOf(p.at)
      if (x < -30) continue
      const is = Math.floor(p.at / each)
      if (is === bucket) points.pop()
      bucket = is
      points.push({ ...p, x, y: yOf(p.usd) })
    }
    const z = { at: until, usd: lastUsd, x: xOf(until), y: yOf(lastUsd) }
    if ((points.at(-1)?.x ?? -1) > z.x - 1) points.pop()
    points.push(z)

    const [starts, ends] = [xOf(r.start), xOf(end)]
    const from = Math.max(xOf(Math.max(now, r.start)), starts, 0)
    const comes = live && ends > from && from < right
    if (comes) {
      const strong = bets ? 1 : phase === 'made' ? 0.8 : 0.42
      fields(k, from, Math.min(right, ends), y0, floor, bets)
      fan(from, Math.min(right, ends), y0, floor, strong, bets ? k.pick : undefined)
    }
    const since = runs ? Math.max(0, starts) : phase === 'made' ? Math.max(0, xOf(makes)) : 0
    const tones = {
      ...{
        up: runs ? ink.up : bets ? ink.weave : ink.soft,
        down: runs ? ink.down : bets ? ink.weave : ink.soft,
      },
      strong: runs ? 0.85 : bets ? 0.55 : 0.5,
      /** Only the last five minutes decide a longer one. */
      late: runs && length > ROUND.step ? xOf(end - ROUND.step) : undefined,
    }
    if (folded < 1) waves(points, since, y0, { ...tones, strong: tones.strong * (1 - folded) })
    if (glow.k > 0.02)
      for (const radius of [84, 60, 36]) {
        const circle = { ...glow, radius }
        if (folded < 1)
          waves(points, since, y0, { ...tones, strong: glow.k * 0.8 * tones.strong * (1 - folded) }, circle)
        if (comes) fan(from, Math.min(right, ends), y0, floor, glow.k, undefined, circle)
      }

    // Each candle opens out of its own closing price, and what isn't part of this round is lighter.
    stops = goes && sticks.length ? [] : points
    if (sticks.length) {
      const w = Math.max(3, Math.min(15, (stick / (b - a)) * right * 0.64))
      for (const [at, open, h, l, close] of sticks) {
        const x = xOf(at + stick / 2)
        if (x < w || x > right + 2) continue
        const [rises, c] = [close >= open, yOf(close)]
        if (goes) stops.push({ at: Math.min(at + stick, until), usd: close, x, y: c })
        const mix = (p: number) => c + (yOf(p) - c) * folded
        pen.globalAlpha = Math.min(1, folded * 2) * (runs && at < r.start ? 0.38 : 1)
        pen.fillStyle = pen.strokeStyle = rises ? ink.up : ink.down
        pen.lineWidth = Math.min(1.6, Math.max(1, w * 0.2))
        pen.beginPath()
        pen.moveTo(x, mix(h))
        pen.lineTo(x, mix(l))
        pen.stroke()
        const [top, low] = [mix(Math.max(open, close)), mix(Math.min(open, close))]
        const tall = Math.max(1.6, low - top)
        pen.beginPath()
        pen.roundRect(x - w / 2, (top + low) / 2 - tall / 2, w, tall, Math.min(2.6, w / 3, tall / 2))
        pen.fill()
      }
      pen.globalAlpha = 1
    }

    // The price to beat. Whatever isn't known yet is only dotted.
    pen.lineWidth = 1.5
    const dotted = (from: number, to: number) => {
      pen.strokeStyle = ink.soft
      pen.setLineDash([1, 5])
      across(from, to, y0)
      pen.setLineDash([])
    }
    if (bets) dotted(Math.max(0, z.x) + 12, Math.min(right, ends))
    else if (phase === 'made') {
      pen.strokeStyle = ink.ink
      across(Math.max(0, xOf(makes)), xOf(now), y0)
      dotted(Math.max(0, xOf(now)) + 5, right)
    } else if (beat !== undefined) {
      pen.strokeStyle = ink.ink
      across(Math.max(0, starts), Math.min(right, ends), y0)
    }

    // The line, softer before the round began.
    if (folded < 1) {
      pen.lineWidth = 2.2
      const cut = runs ? starts : 0
      if (cut > 0) price(points, -30, cut, ink.soft, 0.5 * (1 - folded))
      price(points, Math.max(cut, -30), right + 6, ink.ink, 1 - folded)
      if (live && !k.stopped) {
        pen.globalAlpha = 1 - folded
        dot(z.x, z.y, 5, ink.ink)
      }
      pen.globalAlpha = 1
    }
    on.put('past', { x: z.x + 9, shows: bets ? 1 : 0 })

    chips(k, { ...{ yOf, xOf, right, floor, y0, beat, known, runs }, middle, half })
    if (held) reads(held, right, floor)
    const settles = Math.abs(turn - goes) > 0.001 || moves > 0.3 || glow.k > 0.02
    return settles || threads.live || jumps
  }

  /** One polyline between two places from left to right, cut where it has to be. */
  function price(all: typeof points, from: number, to: number, colour: string, strong: number) {
    pen.strokeStyle = colour
    pen.globalAlpha = strong
    pen.beginPath()
    let drawn = false
    for (let i = 0; i < all.length; i++) {
      const [p, q] = [all[i] as (typeof points)[0], all[i + 1]]
      if (p.x >= from && p.x <= to) {
        if (drawn) pen.lineTo(p.x, p.y)
        else pen.moveTo(p.x, p.y)
        drawn = true
      }
      if (!q) continue
      const at = (x: number) => p.y + ((q.y - p.y) * (x - p.x)) / (q.x - p.x || 1)
      if (p.x < from && q.x > from) {
        pen.moveTo(from, at(from))
        drawn = true
      }
      if (p.x <= to && q.x > to && drawn) pen.lineTo(to, at(to))
    }
    if (drawn) pen.stroke()
    pen.globalAlpha = 1
  }

  type Circle = { x: number; y: number; radius: number }
  /** Threads between the price and the one to beat, each cut where the price crosses over. */
  function waves(
    all: typeof points,
    from: number,
    y0: number,
    tone: { up: string; down: string; strong: number; late: number | undefined },
    circle?: Circle,
  ) {
    const many = on.coarse ? 8 : 13
    // Pieces that stay on one side, with the places where they touch the price to beat.
    const pieces: { up: boolean; xs: number[]; ds: number[] }[] = []
    let piece: (typeof pieces)[0] | undefined
    const add = (x: number, d: number, up: boolean) => {
      if (piece?.up !== up) {
        piece = { up, xs: [], ds: [] }
        pieces.push(piece)
      }
      piece.xs.push(x)
      piece.ds.push(d)
    }
    let was: { x: number; d: number } | undefined
    for (const p of all) {
      const d = p.y - y0
      const here = { x: p.x, d }
      if (was && was.x < from && here.x > from) {
        const at = was.d + ((d - was.d) * (from - was.x)) / (here.x - was.x)
        add(from, at, at < 0)
        was = { x: from, d: at }
      }
      if (p.x >= from) {
        if (was && was.x >= from && was.d * d < 0) {
          const x = was.x + ((p.x - was.x) * was.d) / (was.d - d)
          add(x, 0, was.d < 0)
          add(x, 0, d < 0)
        }
        add(p.x, d, d < 0)
      }
      was = here
    }
    pen.lineWidth = 1
    const sides = tone.up === tone.down ? [undefined] : [true, false]
    const parts: [number, number, number][] =
      tone.late !== undefined && tone.late > from
        ? [
            [from, tone.late, 0.35],
            [tone.late, Number.POSITIVE_INFINITY, 1],
          ]
        : [[from, Number.POSITIVE_INFINITY, 1]]
    for (const up of sides) {
      pen.strokeStyle = up === false ? tone.down : tone.up
      for (const [begins, stops, share] of parts)
        for (let j = 1; j <= many; j++) {
          const part = j / (many + 1)
          pen.globalAlpha = Math.min(
            1,
            tone.strong * share * (1 - (j / many) * 0.45) * (on.coarse ? 1.15 : 1),
          )
          pen.beginPath()
          let any = false
          for (const { up: over, xs, ds } of pieces) {
            if (up !== undefined && over !== up) continue
            let joined = false
            for (let i = 0; i < xs.length; i++) {
              const [x, d] = [xs[i] as number, ds[i] as number]
              if (x < begins - 0.01 || x > stops) continue
              const far = Math.abs(d)
              const wave = Math.min(2.4, far * 0.12) * Math.sin(x / 26 + part * 9)
              const rest = y0 + d * (1 - part) + wave
              const y = threads.live
                ? rest + gives(threads.at(x, rest), far * Math.min(part, 1 - part) * 0.92)
                : rest
              if (circle && (x - circle.x) ** 2 + (y - circle.y) ** 2 > circle.radius ** 2) {
                joined = false
                continue
              }
              if (joined) pen.lineTo(x, y)
              else pen.moveTo(x, y)
              joined = any = true
            }
          }
          if (any) pen.stroke()
        }
    }
    pen.globalAlpha = 1
  }

  /** While people bet: what's above is up and what's below is down. The side they pick stays, and says what it does. */
  function fields(k: Facts, from: number, to: number, y0: number, floor: number, bets: boolean) {
    if (!bets || to - from < 3) return
    for (const side of ['up', 'down'] as const) {
      const [top, tall] = side === 'up' ? [TOP, y0 - TOP] : [y0, floor - TOP - y0]
      if (k.pick && k.pick !== side) continue
      pen.globalAlpha = k.pick ? 1 : 0.75
      pen.fillStyle = side === 'up' ? ink.inWash : ink.outWash
      pen.fillRect(from, top, to - from, tall)
      pen.globalAlpha = 1
    }
  }
  /** Threads that open upwards and downwards from the price to beat, over the time that's still to come. */
  function fan(
    from: number,
    to: number,
    y0: number,
    floor: number,
    strong: number,
    pick: Side | undefined,
    circle?: Circle,
  ) {
    if (to - from < 3) return
    const many = on.coarse ? 6 : 8
    const by = on.coarse ? 7 : 4
    pen.lineWidth = 1
    for (const side of ['up', 'down'] as const) {
      const room = side === 'up' ? y0 - TOP : floor - TOP - y0
      const way = side === 'up' ? -1 : 1
      const mine = pick === side
      pen.strokeStyle = side === 'up' ? ink.up : ink.down
      for (let j = 1; j <= many; j++) {
        const d = (j / many) ** 1.15 * (room - 4)
        pen.globalAlpha = strong * (pick && !mine ? 0.2 : 1) * (0.62 - (j / many) * 0.34)
        pen.beginPath()
        let joined = false
        for (let x = from; x < to + by; x += by) {
          const at = Math.min(x, to)
          const rest = y0 + way * d + 2.2 * Math.sin(at / 19 + j * 0.8)
          const y = threads.live
            ? rest + gives(threads.at(at, rest), Math.min(d * 0.92, (room - d) * 0.8 + 8))
            : rest
          if (circle && (at - circle.x) ** 2 + (y - circle.y) ** 2 > circle.radius ** 2) {
            joined = false
            continue
          }
          if (joined) pen.lineTo(at, y)
          else pen.moveTo(at, y)
          joined = true
        }
        pen.stroke()
      }
      pen.globalAlpha = 1
      if (circle || !mine || room < 26 || to - from < 44) continue
      const { win, here } = on.words()
      const says = to - from > 92 ? here : win
      font(12.5, 560)
      const w = pen.measureText(says).width + 18
      if (to - from < w - 6) continue
      const [x, y] = [(from + to) / 2, y0 + (way * room) / 2]
      pen.globalAlpha = 0.9
      pill(x - w / 2, y - 11, w, 22, 11, side === 'up' ? ink.inWash : ink.outWash)
      pen.globalAlpha = 1
      write(says, x, y + 0.5, 'center', side === 'up' ? ink.up : ink.down, 12.5, 560)
    }
  }
  /** On the right: round prices, the price to beat, and where it ended. */
  function chips(k: Facts, o: Placed) {
    const { yOf, xOf, right, floor, y0 } = o
    const low = floor < 96
    const tall = low ? 22 : 36
    const [size, w] = [low ? 0 : 11, wide - right - 6]
    const { about, beat, ended } = on.words()
    const all: { y: number; says: string; usd: number; back: string; front: string }[] = []
    if (o.beat !== undefined) {
      const [back, front] = o.known ? [ink.ink, ink.page] : [ink.fill, ink.ink]
      all.push({ y: y0, says: o.known ? beat : about, usd: o.beat, back, front })
    }
    if (o.runs && o.known && k.to !== undefined && k.from !== undefined) {
      const [y, end] = [yOf(k.to), endsAt(k.round)]
      const [colour, way] = k.to === k.from ? [ink.soft, 1] : k.to > k.from ? [ink.up, -1] : [ink.down, 1]
      const clear = tall + 4
      const at = Math.abs(y - y0) < clear ? y0 + way * clear : y
      all.push({ y: at, says: ended, usd: k.to, back: colour, front: ink.dark ? ink.page : '#fff' })
      pen.strokeStyle = colour
      pen.lineWidth = 2
      across(Math.max(0, xOf(end - ROUND.step)), xOf(end), y)
    }
    // Round prices, where nothing else is written.
    const rate = on.rate()
    const { a: least, b: most } = { a: (o.middle - o.half) * rate, b: (o.middle + o.half) * rate }
    const rough = (most - least) / 2.8
    const ten = 10 ** Math.floor(Math.log10(rough))
    const step = ([1, 2, 5, 10].find((n) => n * ten >= rough) ?? 10) * ten
    pen.globalAlpha = 0.65
    for (let v = Math.ceil(least / step) * step; v <= most; v += step) {
      const y = yOf(v / rate)
      if (y < 10 || y > floor - 4 || all.some((c) => Math.abs(c.y - y) < 27)) continue
      write(on.bare(v / rate), wide - 6, y, 'right', ink.soft)
    }
    pen.globalAlpha = 1
    for (const c of all) {
      const y = Math.max(tall / 2 + 2, Math.min(floor - tall / 2 - 2, c.y))
      const [middle, price] = [wide - 3 - w / 2, on.bare(c.usd)]
      pill(wide - w - 3, y - tall / 2, w, tall, 11, c.back)
      if (size) {
        pen.globalAlpha = 0.8
        write(c.says, middle, y - 7.5, 'center', c.front, size, 450)
        pen.globalAlpha = 1
      }
      const small = price.length > 7
      write(price, middle, size ? y + 7 : y + 0.5, 'center', c.front, small ? 11.5 : 13, 560)
    }
  }

  /** The price at one moment, with a line down to its time. */
  function reads(is: { x?: number; at?: number }, right: number, floor: number) {
    let best = stops[0]
    if (!best) return
    const to = Math.min(right, is.x ?? 0)
    const far = (p: (typeof stops)[number]) => Math.abs(is.at === undefined ? p.x - to : p.at - is.at)
    for (const p of stops) if (p.x >= 0 && far(p) < far(best)) best = p
    if (is.at === undefined && best.at !== read) on.tap()
    read = best.at
    pen.strokeStyle = ink.soft
    pen.globalAlpha = 0.6
    pen.lineWidth = 1
    pen.beginPath()
    pen.moveTo(best.x, TOP)
    pen.lineTo(best.x, floor)
    pen.stroke()
    pen.globalAlpha = 1
    dot(best.x, best.y, 7, ink.page)
    dot(best.x, best.y, 4.5, ink.ink)
    on.says({ at: best.at, usd: best.usd })
  }
  let read: number | undefined

  const ask = () => {
    if (asked || over) return
    asked = true
    clearTimeout(waits)
    on.soon((ms) => {
      asked = false
      if (over) return
      const moves = draw(ms)
      if (moves && (!on.coarse || finger)) return ask()
      waits = setTimeout(ask, moves ? PACE - 16 : QUIET)
    })
  }
  /** They stopped looking at one moment. */
  const quits = () => {
    if (!held) return false
    on.says(undefined)
    held = read = undefined
    ask()
    return true
  }
  return {
    set(facts) {
      const before = f?.round
      f = { ...(f ?? NOTHING), ...facts } as Facts
      if (before && roundName(before) !== roundName(f.round)) held = read = undefined
      ask()
    },
    size(w, h) {
      ;[wide, high] = [w, h]
      threads.size(w, h)
      ask()
    },
    recolour() {
      ink = on.inks()
      ask()
    },
    wake: ask,
    over(x, y, { pressed, mouse, moved }) {
      if (!on.still) {
        finger = { x, y, strong: pressed ? 1 : 0.55 }
        threads.touch(x, y, finger.strong)
      }
      if (moved || (mouse && !pressed)) held = { x }
      ask()
    },
    gone() {
      finger = undefined
      threads.let()
      quits()
      ask()
    },
    press(x, y) {
      if (seen?.phase !== 'bet' || y > high - FOOT) return
      if (x > seen.xOf(seen.now) + 8 && x <= seen.right) on.picks(y < seen.middle ? 'up' : 'down')
    },
    step(way) {
      const last = stops.length - 1
      const now = held && read !== undefined ? stops.findIndex((p) => p.at === read) : last
      const by = way * (stops === points ? STEPS : 1)
      const next = stops[Math.max(0, Math.min(last, (now < 0 ? last : now) + by))]
      if (next) held = { at: next.at }
      ask()
    },
    quits,
    stop() {
      over = true
      clearTimeout(waits)
    },
  }
}
/** Points an arrow key goes at once. */
const STEPS = 4
const NOTHING: Omit<Facts, 'round'> = {
  ...{ kind: 'line', live: () => undefined, past: [], bars: [] },
  ...{ from: undefined, to: undefined, pick: undefined, stopped: undefined, moves: undefined },
}
interface Placed {
  yOf: (usd: number) => number
  xOf: (at: number) => number
  right: number
  floor: number
  /** The price to beat, or the one now while there's none. */
  y0: number
  beat: number | undefined
  known: boolean
  runs: boolean
  middle: number
  half: number
}
