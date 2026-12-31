/**
 * The graph of a price, drawn by hand on a canvas: a line over our waves that folds into candles and back. It knows no
 * page and no website, only a pen, so the phone draws the same one. What's drawn is worked out in `core/market/look`.
 */
import type { Step } from '@stillmine/core/market/facts'
import {
  type Bar,
  barAt,
  fewer,
  hung,
  isMonths,
  msOf,
  type Point,
  pricesBetween,
  softened,
  timesBetween,
} from '@stillmine/core/market/look'
import { type Signals, signalsOf } from '@stillmine/core/market/signals'

/** As much of a canvas as we use. */
export type Pen = Pick<
  CanvasRenderingContext2D,
  | 'beginPath'
  | 'moveTo'
  | 'lineTo'
  | 'closePath'
  | 'arc'
  | 'roundRect'
  | 'stroke'
  | 'fill'
  | 'fillRect'
  | 'fillText'
  | 'strokeText'
  | 'measureText'
  | 'setLineDash'
  | 'save'
  | 'restore'
  | 'clip'
  | 'clearRect'
> & {
  fillStyle: unknown
  strokeStyle: unknown
  lineWidth: number
  lineCap: string
  lineJoin: string
  globalAlpha: number
  font: string
  textAlign: string
  textBaseline: string
  /** A pen that remembers what it drew under this name puts it there again, and says so. */
  again?(name: string): boolean
  /** What was drawn since `again` said no is remembered. */
  kept?(): void
}
export interface Inks {
  ink: string
  soft: string
  page: string
  /** The coin's own colour. */
  weave: string
  up: string
  down: string
  /** Behind a price that has to rise, or to fall. */
  inWash: string
  outWash: string
  dark: boolean
}

export const STUDIES = ['ma', 'bol', 'rsi', 'vol', 'macd'] as const
export type Study = (typeof STUDIES)[number]
export const HUES = { ma: '#2f6bff', bol: '#a24bd8', rsi: '#a24bd8', macd: '#2f6bff', signal: '#f08a24' }
/** Those that need a strip of their own, and how tall it is. */
const STRIPS = { vol: 46, rsi: 58, macd: 58 } as const
type Strip = keyof typeof STRIPS
export const isStrip = (s: Study): s is Strip => s in STRIPS

/** Something that stands on it where it happened. */
export interface Dot {
  id: string
  /** In milliseconds. */
  at: number
  /** What one cost then. */
  usd?: number | undefined
  /** So wide that two of them at nearly the same time would cover each other. They stand side by side. */
  wide?: number | undefined
}
/** A price they're waiting for. It lies across the graph, and one that's out of sight waits at the edge. */
export interface Ring {
  id: string
  usd: number
}
/**
 * A price that matters to a trade of theirs. What it's called hangs at the left, and a line lies across at its height.
 * Out of sight, its name waits at the edge.
 */
export interface Pin {
  id: 'ends' | 'stop' | 'profit' | 'entry'
  usd: number
  says: string
  /** Everything past it is coloured: under it, over it, or up to another price. */
  past?: 'under' | 'over' | number
  /** It can be pulled up and down. */
  pulls?: boolean
}
/** Somebody pulls one of them to a price, or steps it with an arrow key: up is one, down is less than none. */
export interface Pull {
  id: Pin['id']
  usd?: number
  by?: number
  /** A finger still has it. */
  held: boolean
}
export interface Pins {
  list: readonly Pin[]
  /** The graph steps back until this one is in sight. */
  sees?: Pin['id'] | undefined
  /** A finger has it, so the graph stays as it is. */
  held?: boolean
}
/** Where a finger or the mouse is, for the page to say. */
export interface Seen {
  /** What one cost then. */
  usd: number
  at: number
  /** The candle there. */
  bar?: Bar
  /** What they did there. */
  dot?: string
}
/** Whether it's where it should be, or its place is over or under everything in sight. */
export type Edge = 'here' | 'over' | 'under'
/** What the graph can't do itself. */
export interface Stage {
  pen: Pen
  /** Fewer points and fewer steps, where every one of them costs more. */
  coarse?: boolean
  inks: () => Inks
  /** Everything stands still at once. */
  still: boolean
  soon: (draw: (now: number) => void) => void
  /** The page moves something that lies on the graph: the tag with the last price, or something they did. */
  put: (what: string, to: { x: number; y: number; shows: number; held?: boolean; at?: Edge }) => void
  says: (seen: Seen | undefined) => void
  /** They went back, so there's a way back to now. */
  back: (yes: boolean) => void
  tap: () => void
  price: (usd: number) => string
  /** Without a sign, for the side and the tag. */
  plain: (usd: number, digits?: number) => string
  moment: (at: number, step: Step) => string
  /** Below it. A new day is said in full. */
  time: (at: number, long: number) => string
}

const [WAVES, LONG_WAVE, TURN, TALL] = [24, 96, 0.44, 8]
/** Room over the line, under it and after it. */
const LINE = { top: 62, foot: 116, end: 26 }
/** Under this height it needs less of that, or the line would stand on its head. */
const LOW = 240
/** Over the candles, for the times below them, and for the row of studies under those. */
const BARS = { top: 34, times: 26, studies: 40 }
/** In a small window the candles come first: what's under them waits until this much is left for them. */
const [CLOSE, LEAST] = [20, 56]
/** Milliseconds: folding into candles, bending into another line, another length of candle. */
export const [FOLDS, BENDS, SWAPS] = [640, 560, 460] as const
/** Stepping back to let them choose a price, and room over and under everything then. */
const [AIMS, AIR] = [460, 34]
/** How much room a bell takes, and more than its price: with an arrow when that's out of sight. */
const BELL = { high: 30, here: 44, away: 60 }
/** Milliseconds for a trade's price to come in, and how softly it goes to a new place. */
const [COMES, GLIDES] = [340, 70]
/** Stepping back for one, what's in sight now never gets lower than this part of the graph. */
const STAYS = 0.42
/** Two names at nearly the same height stand this far apart. */
const APART = 34
/** The room in a name besides its words, and more of it for an arrow and for what it's pulled by. */
const NAME = { room: 24, arrow: 18, pull: 20 }
/** How near the edge the chosen price may be dragged. */
const NEAR_EDGE = 8
/** The graph never steps back further than this, as a part of today's price. */
const FARTHEST = 20
/** Wider than this is a computer's. */
const WIDE = 700
/** A price that hardly moved is drawn as one that hardly moved. The second is for money that's meant to stand still. */
const FLAT = [0.006, 0.03] as const

const mix = (a: number, b: number, k: number) => a + (b - a) * k
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const ease = (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2)
const out = (k: number) => 1 - (1 - k) ** 4
/** How much of the way is gone in this frame, for something that comes to rest softly. */
const nears = (ms: number, slow: number) => 1 - Math.exp(-ms / slow)

interface Line {
  points: Point[]
  from: number
  to: number
  low: number
  high: number
  first: number
  top: number
  foot: number
}
interface View {
  from: number
  to: number
  low: number
  high: number
}

export type Graph = ReturnType<typeof makeGraph>

export function makeGraph(stage: Stage) {
  const { pen, still, coarse } = stage
  /** Points across the line. A new one starts from where the old one stood, so every line has as many. */
  const N = coarse ? 188 : 300
  /** In how many steps a candle opens. Those at the same step are drawn as one. */
  const OPENS = coarse ? 5 : 12
  /** Counted up with every line, so what's drawn from it has a name. */
  let lines = 0
  let [w, h] = [0, 0]
  let inks = stage.inks()
  let steady = false
  let dots: readonly Dot[] = []

  // The line
  let line: Line | undefined
  /** How far it has bent into the new one, and what it bends out of. */
  let bend = 1
  let was: number[] | undefined
  let shown: number[] = []

  // The candles
  let kind: 'line' | 'bars' = 'line'
  let step: Step = 15
  let bars: Bar[] = []
  let signals: Signals | undefined
  /** The last one moves softly to its new price. */
  let live: Bar | undefined
  /** How many are in sight, and the moment at the right edge. */
  let [many, end] = [46, 0]
  let [low, high] = [0, 1]
  let edge = 0
  let studies: readonly Study[] = ['vol']
  /** 0 is a line, 1 is candles. */
  let fold = 0
  let swap = 1
  let next: (() => void) | undefined
  const tall: Record<Strip, number> = { vol: 1, rsi: 0, macd: 0 }
  const lit = { ma: 0, bol: 0 }
  const rungs = new Map<number, number>()

  /** The price they're choosing, and what it costs now. It stays while the graph goes back to where it was. */
  let aim: { to: number; now: number } | undefined
  let [aims, aimed] = [false, 0]
  /** How much is in sight over and under today's price while they choose, as a part of it. */
  let [room, wants] = [0.3, 0.3]
  let rings: readonly Ring[] = []
  /** Where each of them hangs now. What's written beside the graph makes room for them. */
  let bells: { id: string; y: number; is: number; back: number; wide: number; at: Edge }[] = []
  /** Where a price is on the graph, as it was last drawn. */
  let scale = { low: 0, high: 1, top: 0, per: 1 }

  /** A trade's prices: how far each has come in, and where it is on its way to a new place. */
  const pins = new Map<Pin['id'], { is: Pin; at: number; shows: number; on: boolean; y: number }>()
  let sees: Pin['id'] | undefined
  /** How far the graph has stepped back for that one, and what's in sight then. */
  let steps = 0
  const sight: Record<'line' | 'bars', { low: number; high: number } | undefined> = {
    line: undefined,
    bars: undefined,
  }
  /** Under a finger nothing else moves. */
  let locks: { low: number; high: number } | undefined
  /** Where their names stand, so nothing else is written there. */
  let names: { y: number; wide: number }[] = []

  let finger: { x: number; y: number; bar?: number; snap?: number } | undefined
  /** Milliseconds of the graph for each one of ours: how fast it glides on. */
  let glide = 0
  let waits = 0
  let dim = 0
  let [until, last, running, over] = [0, 0, false, false]
  const labels: Record<'high' | 'low', { x: number; y: number } | undefined> = {
    high: undefined,
    low: undefined,
  }

  const wide = () => w > WIDE
  const barsWide = () => w - 62
  /** As far right as one can go: a little after the last candle. */
  const newest = () => (bars.at(-1)?.at ?? 0) + msOf(step) * 2.2
  const fits = () => Math.round(barsWide() / (wide() ? 9.5 : 7.6))
  const limit = () => {
    const first = (bars[0]?.at ?? 0) + many * msOf(step) * 0.6
    end = clamp(end, Math.min(first, newest()), newest())
  }

  function wake(ms = 700) {
    until = Math.max(until, performance.now() + ms)
    if (running || over || !w) return
    running = true
    last = performance.now() - 16
    stage.soon(draw)
  }

  /** The lowest and highest of the candles in sight, with some air. */
  function reach(): [number, number] {
    const long = msOf(step)
    const from = end - many * long
    const on = bars
      .map((_, i) => i)
      .filter((i) => (bars[i]?.at ?? 0) + long > from && (bars[i]?.at ?? 0) < end)
    if (!on.length) return [low, high]
    let a = Math.min(...on.map((i) => bars[i]?.low ?? 0))
    let z = Math.max(...on.map((i) => bars[i]?.high ?? 0))
    if (steady) {
      const middle = on.map((i) => bars[i]?.close ?? 0).sort((x, y) => x - y)[on.length >> 1] as number
      a = Math.min(a, middle * (1 - FLAT[1] / 2))
      z = Math.max(z, middle * (1 + FLAT[1] / 2))
    }
    if (studies.includes('bol'))
      for (const i of on) {
        a = Math.min(a, signals?.under[i] ?? a)
        z = Math.max(z, signals?.over[i] ?? z)
      }
    const air = Math.max((z - a) * 0.07, z * 0.0004)
    return [a - air, z + air]
  }

  // ---- What's drawn ---------------------------------------------------------------------------------------------------------
  const font = (size: number, weight = 480) => {
    pen.font = `${weight} ${size}px Geist, system-ui`
  }
  const rule = (x1: number, y1: number, x2: number, y2: number) => {
    pen.beginPath()
    pen.moveTo(x1, y1)
    pen.lineTo(x2, y2)
    pen.stroke()
  }
  const write = (says: string, x: number, y: number, align: string) => {
    pen.textAlign = align
    pen.textBaseline = 'middle'
    pen.fillText(says, x, y)
  }
  /** In a dark pill, where a finger is. */
  function pill(says: string, x: number, y: number, right: boolean) {
    font(12, 560)
    const size = pen.measureText(says).width + 16
    const left = right ? x - size : x - size / 2
    pen.fillStyle = inks.ink
    pen.beginPath()
    pen.roundRect(left, y - 12, size, 24, 12)
    pen.fill()
    pen.fillStyle = inks.page
    write(says, left + size / 2, y + 0.5, 'center')
  }
  /** Hangs the bells. Those at nearly the same height hang beside each other, and the last price keeps its place. */
  function hang(level: (usd: number) => number, foot: number, tag: number | undefined, axis: number) {
    const cols: { all: number[]; wide: number }[] = []
    font(13, 500)
    bells = rings.map((r) => {
      const is = level(r.usd)
      const y = clamp(is, 16, foot + (fold > 0.5 ? -4 : 40))
      const at = is < 8 ? 'over' : is > foot + 44 ? 'under' : 'here'
      const wide = pen.measureText(stage.price(r.usd)).width + (at === 'here' ? BELL.here : BELL.away)
      const past = tag !== undefined && Math.abs(tag - y) < BELL.high ? axis : 0
      let col = 0
      while (cols[col]?.all.some((other) => Math.abs(other - y) < BELL.high)) col++
      const back = cols.slice(0, col).reduce((sum, c) => sum + c.wide, past)
      cols[col] = { all: [...(cols[col]?.all ?? []), y], wide: Math.max(cols[col]?.wide ?? 0, wide) }
      return { id: r.id, y, is, back, wide, at }
    })
  }
  /** How free the right side is at this height, for something that reaches this far to the right. */
  const free = (y: number, end = w) =>
    aimed || finger
      ? 1
      : bells.reduce(
          (is, b) => (end < w - b.wide - 8 - b.back ? is : Math.min(is, clamp((Math.abs(b.y - y) - 14) / 8))),
          1,
        )

  /** A dollar that stood still all day has no highest and no lowest worth pointing at. */
  const differ = (top = 0, foot = 0) => stage.price(top) !== stage.price(foot)
  /** The highest and the lowest price, where they happened. They glide when the place changes. */
  function mark(
    which: 'high' | 'low',
    at: { usd: number; x: number } | undefined,
    y: number,
    right: number,
    alpha: number,
  ) {
    if (!at || alpha < 0.01) return
    const says = stage.price(at.usd)
    font(13, 520)
    const half = pen.measureText(says).width / 2
    const x = clamp(at.x, half + 14, right - half - 10)
    const l = labels[which]
    if (!l || still) labels[which] = { x, y }
    else {
      l.x = mix(l.x, x, 0.24)
      l.y = mix(l.y, y, 0.24)
      if (Math.abs(l.x - x) > 0.3 || Math.abs(l.y - y) > 0.3) wake(60)
    }
    const { x: a, y: b } = labels[which] as { x: number; y: number }
    const named = names.reduce(
      (is, n) => (a - half > n.wide + 14 ? is : Math.min(is, clamp((Math.abs(n.y - b) - 26) / 8))),
      1,
    )
    pen.globalAlpha = alpha * free(b, a + half) * named
    pen.lineWidth = 5
    pen.strokeStyle = inks.page
    pen.textAlign = 'center'
    pen.textBaseline = 'middle'
    pen.strokeText(says, a, b)
    pen.fillStyle = inks.soft
    write(says, a, b, 'center')
    pen.globalAlpha = 1
  }

  /** Everything that moves by itself, a frame further. */
  function further(ms: number, now: number) {
    const soft = still ? 1 : nears(ms, 90)
    const to = kind === 'bars' && bars.length ? 1 : 0
    if (fold !== to) fold = still ? to : clamp(fold + Math.sign(to - fold) * (ms / FOLDS))
    if (bend < 1) bend = still ? 1 : Math.min(1, bend + ms / BENDS)
    if (swap < 1) {
      swap = still ? 1 : Math.min(1, swap + ms / SWAPS)
      if (swap >= 0.5 && next) {
        next()
        next = undefined
      }
    }
    if (aimed !== +aims) aimed = still ? +aims : clamp(aimed + (aims ? 1 : -1) * (ms / AIMS))
    room = Math.abs(room - wants) < 0.0005 ? wants : mix(room, wants, soft)
    if (room !== wants && aimed) wake(60)
    if (steps !== +!!sees) steps = still ? +!!sees : clamp(steps + (sees ? 1 : -1) * (ms / AIMS))
    for (const [id, p] of pins) {
      const to = +p.on
      // Gone only after it was drawn as nothing, or its name would stay where it was last seen.
      if (!p.on && !p.shows) {
        pins.delete(id)
        continue
      }
      if (p.shows !== to) p.shows = still ? to : clamp(p.shows + (p.on ? 1 : -1) * (ms / COMES))
      p.at = still || Math.abs(p.at / p.is.usd - 1) < 2e-5 ? p.is.usd : mix(p.at, p.is.usd, nears(ms, GLIDES))
      if (p.shows !== to || p.at !== p.is.usd) wake(60)
    }
    if (steps % 1) wake(60)
    dim = mix(dim, waits && now - waits > 260 ? 1 : 0, soft)
    let spare = h - BARS.top - BARS.times - BARS.studies - 6 - LEAST
    for (const s of ['vol', 'rsi', 'macd'] as const) {
      if (studies.includes(s)) spare -= STRIPS[s] + 8
      tall[s] = mix(tall[s], studies.includes(s) && spare >= 0 ? 1 : 0, soft)
    }
    for (const s of ['ma', 'bol'] as const) lit[s] = mix(lit[s], studies.includes(s) ? 1 : 0, soft)
    if (!bars.length) return
    if (glide && !finger) {
      end -= glide * ms
      limit()
      glide *= Math.exp(-ms / 260)
      if (Math.abs(glide) < msOf(step) / 4_000) glide = 0
      else wake(80)
    }
    // Whoever looks at now stays at now when a new one comes. Whoever went back stays where they are.
    if (newest() !== edge) {
      const by = newest() - edge
      if (end >= edge - msOf(step) / 2) end += by
      edge = newest()
      wake(200)
    }
    const [a, z] = reach()
    low = mix(low, a, soft)
    high = mix(high, z, soft)
    const newestBar = bars.at(-1) as Bar
    if (!live || live.at !== newestBar.at) live = { ...newestBar }
    for (const k of ['open', 'high', 'low', 'close', 'volume'] as const)
      live[k] = mix(live[k], newestBar[k], soft)
    if (Math.abs(low - a) + Math.abs(high - z) > (z - a) * 0.004) wake(60)
  }

  function draw(now: number) {
    if (over) return
    // On a busy computer a frame can be dated before the moment it was asked for. Time going back would throw the line far
    // past where it's going.
    const ms = clamp(now - last || 16, 1, 48)
    last = now
    further(ms, now)
    pen.clearRect(0, 0, w, h)
    pen.lineCap = pen.lineJoin = 'round'

    const E = ease(fold)
    const long = msOf(step)
    font(12)
    const axis = Math.max(54, pen.measureText(stage.plain(high)).width + 16)
    const strips = (Object.keys(STRIPS) as Strip[]).reduce((s, n) => s + tall[n] * (STRIPS[n] + 8), 0)
    const [above, under] = h < LOW ? [26, 40] : [LINE.top, LINE.foot]
    const barsEnd = w - axis
    const barsTop = h < LOW ? CLOSE : BARS.top
    const barsFoot = h - BARS.studies - BARS.times - strips - 6
    // To choose a price they need room over and under today's, so the graph steps back before the line is dragged. Then a
    // pixel is worth the same money all the way.
    const A = ease(aimed)
    const back = (of: View): View =>
      aim && A
        ? {
            ...of,
            low: mix(of.low, Math.min(of.low, aim.now * Math.max(0, 1 - room)), A),
            high: mix(of.high, Math.max(of.high, aim.now * (1 + room)), A),
          }
        : of
    // A trade's price that's out of sight comes into it, as far as what's there now can still be read.
    const S = ease(steps)
    const farther = (of: View, name: 'line' | 'bars'): View => {
      const at = sees && pins.get(sees)?.at
      if (!S) sight[name] = undefined
      else if (at) {
        const tall = of.high - of.low
        let [a, z] = locks ? [locks.low, locks.high] : [of.low, of.high]
        if (!locks && at < a) a = Math.max(at - (z - at) * 0.12, z - tall / STAYS)
        else if (!locks && at > z) z = Math.min(at + (at - a) * 0.12, a + tall / STAYS)
        const was = sight[name]
        const soft = still || !was ? 1 : nears(ms, 90)
        sight[name] = { low: mix(was?.low ?? a, a, soft), high: mix(was?.high ?? z, z, soft) }
        if (was && Math.abs(was.low - a) + Math.abs(was.high - z) > tall * 0.004) wake(60)
      }
      const to = sight[name]
      return to ? { ...of, low: mix(of.low, to.low, S), high: mix(of.high, to.high, S) } : of
    }
    const base = farther(back(line ?? { from: 0, to: 1, low: 0, high: 1 }), 'line')
    const there = bars.length ? farther(back({ from: end - many * long, to: end, low, high }), 'bars') : base
    const v = {
      ...{ from: mix(base.from, there.from, E), to: mix(base.to, there.to, E) },
      ...{ low: mix(base.low, there.low, E), high: mix(base.high, there.high, E) },
    }
    const M = Math.max(A, S)
    const top = mix(mix(above, AIR, M), barsTop, E)
    const foot = mix(mix(h - under, h - AIR, M), barsFoot, E)
    const right = mix(w - LINE.end, barsEnd, E)
    const across = (at: number) => ((at - v.from) / (v.to - v.from)) * right
    const level = (price: number) => top + ((v.high - price) / (v.high - v.low)) * (foot - top)
    const when = (x: number) => v.from + (x / right) * (v.to - v.from)
    scale = { low: v.low, high: v.high, top, per: (v.high - v.low) / (foot - top) }
    /** Where the price they're choosing is, and where the handle for it stands. */
    const aimY = aim && clamp(level(aim.to), NEAR_EDGE, h - NEAR_EDGE)

    // The line as heights from left to right.
    const middle = (above + h - under) / 2
    const stop = line ? Math.min(w, across(line.to)) : w - LINE.end
    const ys = new Array<number>(N + 1).fill(middle)
    if (line) {
      const { points: p } = line
      let i = 0
      for (let n = 0; n <= N; n++) {
        const t = when((n / N) * stop)
        while (i < p.length - 2 && (p[i + 1] as Point)[0] < t) i++
        const [a, b] = [p[i] as Point, p[i + 1] as Point]
        ys[n] = level(mix(a[1], b[1], clamp((t - a[0]) / (b[0] - a[0] || 1))))
      }
    }
    if (bend < 1) for (let n = 0; n <= N; n++) ys[n] = mix(was?.[n] ?? middle, ys[n] as number, out(bend))
    shown = ys
    const at = (x: number, list = ys) => {
      const n = clamp(x / stop) * N
      const i = Math.floor(n)
      return mix(list[i] as number, list[Math.min(N, i + 1)] as number, n - i)
    }
    const held = finger && kind === 'line' && fold < 0.3 && line ? clamp(finger.x, 0, stop) : undefined

    if (aim && aimY !== undefined && A) {
      // From today's price to the one they want to hear about. The graph stays in front of it.
      const today = level(aim.now)
      pen.globalAlpha = A * 0.8
      pen.fillStyle = aim.to >= aim.now ? inks.inWash : inks.outWash
      pen.fillRect(0, Math.min(today, aimY), w, Math.abs(today - aimY))
      pen.globalAlpha = 1
    }
    /** The lowest a name may stand. */
    // It may lie on the volume, never on the hours under it.
    const lowest = mix(h - 18, foot - 16 + Math.min(18, strips), E)
    place(level, lowest)
    for (const p of pins.values()) {
      const y = level(p.at)
      if (p.is.past === undefined || y < 6 || y > lowest + 12) continue
      const { past } = p.is
      const to = past === 'under' ? mix(h, foot + 10, E) : past === 'over' ? 0 : level(past)
      const gain = p.is.id === 'profit'
      pen.globalAlpha = 0.85 * p.shows * (1 - A) * (gain ? S : 1)
      pen.fillStyle = gain ? inks.inWash : inks.outWash
      pen.fillRect(0, Math.min(y, to), w, Math.abs(to - y))
      pen.globalAlpha = 1
    }
    const ladder = bars.length
      ? pricesBetween(there.low, there.high, barsFoot - barsTop)
      : { list: [], step: 1 }
    hang(level, foot, bars.length && fold > 0.5 ? level((bars.at(-1) as Bar).close) : undefined, axis)
    if (fold < 1)
      waves({
        E,
        ys,
        at,
        stop,
        ladder,
        barsEnd,
        barsTop,
        barsFoot,
        there,
        A,
        S: S ? `${S} ${v.low} ${v.high}` : '',
      })
    else ladderOnly(ladder.list, level, barsEnd, foot, ms)
    if (held !== undefined) {
      pen.globalAlpha = 0.72
      pen.fillStyle = inks.page
      pen.fillRect(held, 0, w - held, h)
      pen.globalAlpha = 1
    }
    if (bars.length && fold > 0)
      candles({ across, level, v, right, foot, ladder, axis, E, A, aimY: A ? aimY : undefined })
    else stage.put('tag', { x: 0, y: 0, shows: 0 })
    if (line && fold < 1) theLine({ ys, stop, held, at, A })
    if (finger && kind === 'bars' && fold > 0.9 && bars.length)
      underFinger({ across, when, v, top, foot, right })

    lie({ level, lowest, foot, right: mix(w, barsEnd, E), A })
    let caught: string | undefined
    let next: { x: number; y: number } | undefined
    for (const d of dots.toReversed()) {
      const own = across(d.at)
      const y = mix(at(own), d.usd === undefined ? at(own) : level(d.usd), E)
      const { wide = 0 } = d
      const x = next && Math.abs(next.y - y) < wide ? Math.min(own, Math.min(next.x, stop) - wide) : own
      if (wide) next = { x, y }
      const inside = !!line && x > 4 && x < stop + 6 && y > 4 && y < h - 8 && dim < 0.5 && aimed < 0.1
      const on = inside && !!finger && Math.abs(x - finger.x) < 11
      if (on) caught = d.id
      stage.put(d.id, { x: Math.min(x, stop), y, shows: inside ? 1 : 0, held: on })
    }
    pen.strokeStyle = inks.ink
    pen.lineWidth = 1
    pen.setLineDash([1, 4])
    for (const { id, y, is, back, at } of bells) {
      stage.put(id, { x: -back, y, shows: aimed || finger ? 0 : 1, at })
      if (y !== is || A === 1) continue
      pen.globalAlpha = 0.45 * (1 - A)
      rule(0, y, w - 70, y)
    }
    pen.setLineDash([])
    if (aimY !== undefined && A) {
      pen.globalAlpha = A
      pen.lineWidth = 1.6
      rule(0, aimY, w, aimY)
    }
    pen.globalAlpha = 1
    stage.put('aim', { x: 0, y: aimY ?? 0, shows: aim ? A : 0 })
    tell(held === undefined ? undefined : when(held), caught)
    stage.back(kind === 'bars' && fold > 0.8 && newest() - end > long * 3)
    // How much of the line's end fades out is the page's to draw.
    stage.put('fades', { x: stop, y: 0, shows: line ? Math.max(0, 1 - E * 1.6) : 0 })

    const moves = fold % 1 || aimed % 1 || bend < 1 || swap < 1
    const busy = now < until || moves || (waits && dim < 0.99) || (dim > 0.01 && dim < 0.99)
    if (busy || (kind === 'bars' && bars.length > 0) !== !!fold) stage.soon(draw)
    else running = false
  }

  /** Where each name hangs. Two at the same height go apart, and the price they came in at stands beside. */
  function place(level: (usd: number) => number, lowest: number) {
    font(13, 560)
    names = []
    const first = pins.get('stop')?.on ? pins.get('stop') : pins.get('ends')
    const main = first && clamp(level(first.at), 18, lowest)
    for (const p of pins.values()) {
      const y = clamp(level(p.at), 18, lowest)
      const away = p.is.id === 'profit' && main !== undefined && Math.abs(y - main) < APART
      p.y = away ? (main as number) + (p.at >= (first as { at: number }).at ? -APART : APART) : y
      if (p.is.id === 'entry') continue
      const out = level(p.at) < 6 || level(p.at) > lowest + 12
      const more = out ? NAME.arrow : p.is.pulls ? NAME.pull : 0
      if (p.on) names.push({ y: p.y, wide: pen.measureText(p.is.says).width + NAME.room + more })
    }
  }
  /** The lines of a trade's prices, each at its height. */
  function lie(o: {
    level: (usd: number) => number
    lowest: number
    foot: number
    right: number
    A: number
  }) {
    for (const [id, p] of pins) {
      const y = o.level(p.at)
      const shows = p.shows * (1 - o.A)
      if (id === 'entry') {
        const inside = y > 12 && y < o.foot + 8
        const by = names.reduce((x, n) => (Math.abs(n.y - y) < 29 ? Math.max(x, n.wide + 6) : x), 0)
        stage.put(`pin-${id}`, { x: by, y, shows: inside ? shows * (finger ? 0.3 : 1) : 0, at: 'here' })
        if (!inside) continue
        font(13, 560)
        const from = 8 + by + pen.measureText(p.is.says).width + NAME.room + 6
        pen.globalAlpha = shows * 0.7
        pen.strokeStyle = inks.ink
        pen.lineWidth = 1.2
        pen.setLineDash([4, 4])
        rule(from, y, o.right, y)
        pen.setLineDash([])
        continue
      }
      const at: Edge = y <= 6 ? 'over' : y >= o.lowest + 12 ? 'under' : 'here'
      stage.put(`pin-${id}`, { x: 0, y: p.y, shows, at })
      if (at !== 'here') continue
      pen.globalAlpha = shows
      pen.strokeStyle = id === 'profit' ? inks.up : inks.down
      pen.lineWidth = 1.8
      rule(0, y, w * p.shows, y)
    }
    pen.globalAlpha = 1
  }

  /** Our waves. On their way to candles each lies down on the price that's its own, and the rest go with it. */
  function waves(o: {
    E: number
    ys: number[]
    at: (x: number, list?: number[]) => number
    stop: number
    ladder: { list: number[] }
    barsEnd: number
    barsTop: number
    barsFoot: number
    there: View
    A: number
    /** How far it has stepped back for a trade's price. */
    S: string
  }) {
    // Under a finger only the line changes.
    const far = o.A || o.S ? `${o.A} ${room} ${aim?.now} ${o.S}` : ''
    const name = `${lines} ${w} ${h} ${inks.weave} ${dim.toFixed(2)} ${o.ladder.list.length} ${far}`
    if (!fold && bend === 1 && !(aimed % 1) && !(steps % 1) && pen.again?.(name)) return
    const near = wide() ? 0.55 : 1
    const one = hung(o.ys, Math.round((8 * near * N) / 300))
    const two = hung(one, Math.round((20 * near * N) / 300))
    const under = (x: number, deep: number) =>
      mix(mix(o.at(x), o.at(x, one), clamp(deep / 0.16)), o.at(x, two), clamp((deep - 0.16) / 0.5))
    const down = [...o.ladder.list].reverse()
    const lies = (price: number) =>
      o.barsTop + ((o.there.high - price) / (o.there.high - o.there.low)) * (o.barsFoot - o.barsTop)
    const right = mix(w, o.barsEnd, o.E)
    const every = coarse ? 7 : wide() ? 6 : 5
    const taken = new Set<number>()
    pen.lineWidth = 0.95
    pen.strokeStyle = inks.weave
    for (let j = 1; j <= WAVES; j++) {
      const deep = (j / WAVES) ** 1.2
      const own = down.length ? Math.round(((j - 1) / (WAVES - 1)) * (down.length - 1)) : 0
      const flat = ease(clamp(fold * 1.35 - (0.35 * j) / WAVES))
      const first = !taken.has(own)
      taken.add(own)
      const bright = (inks.dark ? 0.62 : 0.9) * (1 - deep) ** 0.62 * mix(1, 0.55, dim) + 0.03
      const alpha = first ? mix(bright, 0.34, flat) : bright * (1 - flat) ** 1.5
      if (alpha < 0.01) continue
      const to = down.length ? lies(down[own] as number) : 0
      pen.globalAlpha = alpha
      pen.beginPath()
      for (let x = 0; ; x = Math.min(right, x + every)) {
        const woven =
          mix(under(x, deep), h - 4, deep) + TALL * deep * Math.sin((x / LONG_WAVE) * 2 * Math.PI + j * TURN)
        const y = mix(woven, to, flat)
        if (x) pen.lineTo(x, y)
        else pen.moveTo(x, y)
        if (x >= right) break
      }
      pen.stroke()
    }
    pen.globalAlpha = 1
    pen.kept?.()
    rungs.clear()
    for (const t of o.ladder.list) rungs.set(t, 1)
  }
  /** The lines of the round prices. One that comes or goes does it softly. */
  function ladderOnly(list: number[], level: (p: number) => number, right: number, foot: number, ms: number) {
    for (const t of list) if (!rungs.has(t)) rungs.set(t, 0)
    pen.lineWidth = 0.95
    pen.strokeStyle = inks.weave
    for (const [t, a] of rungs) {
      const on = list.includes(t)
      const n = mix(a, on ? 1 : 0, still ? 1 : nears(ms, 90))
      if (n < 0.02 && !on) {
        rungs.delete(t)
        continue
      }
      rungs.set(t, n)
      const y = level(t)
      if (y < 4 || y > foot + 8) continue
      pen.globalAlpha = n * 0.34
      rule(0, y, right, y)
    }
    pen.globalAlpha = 1
  }

  /** Its last point, and the highest and lowest price where they happened. */
  function theLine({
    ys,
    stop,
    held,
    at,
    A,
  }: {
    ys: number[]
    stop: number
    held: number | undefined
    at: (x: number) => number
    A: number
  }) {
    const shows = (1 - clamp((fold - 0.3) / 0.42)) * mix(1, 0.55, dim)
    const stroke = () => {
      pen.beginPath()
      for (let n = 0; n <= N; n++) {
        const [x, y] = [(n / N) * stop, ys[n] as number]
        if (n) pen.lineTo(x, y)
        else pen.moveTo(x, y)
      }
      pen.stroke()
    }
    pen.lineWidth = 2.6
    pen.strokeStyle = inks.ink
    pen.globalAlpha = shows
    if (held === undefined) stroke()
    else {
      for (const [from, to, alpha] of [
        [0, held, 1],
        [held, w, 0.2],
      ] as const) {
        pen.save()
        pen.globalAlpha = alpha
        pen.beginPath()
        pen.roundRect(from, 0, Math.max(0, to - from), h, 0)
        pen.clip()
        stroke()
        pen.restore()
      }
      pen.globalAlpha = 0.5
      pen.lineWidth = 1
      pen.strokeStyle = inks.soft
      pen.setLineDash([1, 4])
      rule(held, 18, held, h - 4)
      pen.setLineDash([])
    }
    const x = held ?? stop
    pen.globalAlpha = (1 - clamp(fold * 4)) * mix(1, 0.55, dim)
    pen.fillStyle = inks.ink
    pen.beginPath()
    pen.arc(x, at(x), 5.5, 0, 7)
    pen.fill()
    pen.globalAlpha = 1
    if (fold > 0.4 || !line || line.top === line.foot) return
    let [a, b] = [0, 0]
    for (let n = 1; n <= N; n++) {
      if ((ys[n] as number) < (ys[a] as number)) a = n
      if ((ys[n] as number) > (ys[b] as number)) b = n
    }
    const alpha =
      held === undefined ? clamp((bend - 0.55) / 0.3) * (1 - dim) * (1 - clamp(fold * 3)) * (1 - A) : 0
    if (differ(line.top, line.foot)) {
      mark('high', { usd: line.top, x: (a / N) * stop }, (ys[a] as number) - 17, w, alpha)
      mark('low', { usd: line.foot, x: (b / N) * stop }, (ys[b] as number) + 19, w, alpha)
    }
  }

  function candles(o: {
    across: (at: number) => number
    level: (price: number) => number
    v: View
    right: number
    foot: number
    ladder: { list: number[]; step: number }
    axis: number
    E: number
    A: number
    aimY: number | undefined
  }) {
    const { across, level, v, right, foot, E } = o
    const long = msOf(step)
    const newestBar = live as Bar
    const Q = swap < 0.5 ? 1 - swap * 2 : swap * 2 - 1
    const written = clamp((fold - 0.55) / 0.45) * Q
    const lastY = level(newestBar.close)
    const digits = Math.max(0, -Math.floor(Math.log10(o.ladder.step) + 1e-9))
    const curl = kind === 'bars' && finger ? clamp(finger.y, BARS.top - 20, foot) : undefined
    // Round prices beside it. One in the way of the tag, or of a finger's, steps back.
    font(12)
    pen.fillStyle = inks.soft
    for (const [t, a] of rungs) {
      const y = level(t)
      if (y <= 8 || y >= foot + 6) continue
      const shown =
        free(y) *
        clamp((Math.abs(y - lastY) - 12) / 8) *
        (curl === undefined ? 1 : clamp((Math.abs(y - curl) - 12) / 6)) *
        (o.aimY === undefined ? 1 : mix(1, clamp((Math.abs(y - o.aimY) - 22) / 8), o.A))
      if (written * a * shown < 0.01) continue
      pen.globalAlpha = written * a * shown
      write(stage.plain(t, digits), w - 10, y, 'right')
    }
    const times = timesBetween(v.from, v.to, right)
    const snap = kind === 'bars' ? finger?.snap : undefined
    for (const t of times.list) {
      if (t > newestBar.at + long) continue
      const x = across(t)
      const alpha =
        written *
        clamp((x - 14) / 26) *
        clamp((right - x + 4) / 26) *
        (snap === undefined ? 1 : clamp((Math.abs(x - snap) - 56) / 14))
      if (alpha < 0.01) continue
      const midnight =
        !isMonths(times.step) &&
        times.step < 86_400_000 &&
        !new Date(t).getHours() &&
        !new Date(t).getMinutes()
      pen.globalAlpha = alpha
      font(12, midnight ? 620 : 480)
      pen.fillStyle = midnight ? inks.ink : inks.soft
      write(stage.time(t, midnight ? 86_400_000 : times.step), x, h - BARS.studies - 12, 'center')
    }

    let from = 0
    while (from < bars.length - 1 && (bars[from]?.at ?? 0) + long * 2 <= v.from) from++
    let to = bars.length - 1
    while (to > from && (bars[to]?.at ?? 0) > v.to + long) to--
    const thick = clamp(Math.abs(across(long) - across(0)) * 0.66, 1.2, 15)
    const x = (i: number) => across((bars[i]?.at ?? 0) + long / 2)
    const bar = (i: number) => (i === bars.length - 1 ? newestBar : (bars[i] as Bar))
    /** From the middle of the page outwards. */
    const opened = (i: number) =>
      fold === 1 && Q === 1
        ? 1
        : ease(clamp(fold * 1.55 - (0.55 * Math.abs(x(i) - right / 2)) / (right / 2))) * ease(clamp(Q))
    pen.save()
    pen.beginPath()
    pen.roundRect(0, 0, right + 2, h, 0)
    pen.clip()
    const path = (
      list: readonly (number | undefined)[],
      y: (n: number) => number,
      hue: string,
      alpha: number,
      size = 1.5,
    ) => {
      pen.globalAlpha = alpha
      pen.strokeStyle = hue
      pen.lineWidth = size
      pen.beginPath()
      let on = false
      for (let i = Math.max(0, from - 1); i <= Math.min(bars.length - 1, to + 1); i++) {
        const n = list[i]
        if (n === undefined) continue
        if (on) pen.lineTo(x(i), y(n))
        else pen.moveTo(x(i), y(n))
        on = true
      }
      pen.stroke()
    }
    /** Bars of one colour are one shape, so ninety of them cost as much as one. */
    const both = (
      alpha: number,
      each: (i: number, up: boolean) => [number, number, number, number] | undefined,
    ) => {
      for (const up of [true, false]) {
        pen.globalAlpha = alpha
        pen.fillStyle = up ? inks.up : inks.down
        pen.beginPath()
        for (let i = from; i <= to; i++) {
          const r = each(i, up)
          if (r) pen.roundRect(...r, Math.min(2, r[2] / 3, r[3] / 2))
        }
        pen.fill()
      }
    }
    let floor = h - BARS.studies - BARS.times
    const scales: [string, number, number][] = []
    for (const s of ['vol', 'rsi', 'macd'] as const) {
      const a = tall[s]
      if (a < 0.02) continue
      const [room, y0, alpha] = [STRIPS[s] * a, floor, a * E * Q]
      floor -= (STRIPS[s] + 8) * a
      if (s === 'vol') {
        let most = 0
        for (let i = from; i <= to; i++) most = Math.max(most, bar(i).volume)
        both(alpha * 0.32, (i, up) => {
          const b = bar(i)
          if (!b.volume || b.close >= b.open !== up) return undefined
          const size = Math.max(1, (b.volume / (most || 1)) * room * opened(i))
          return [x(i) - thick / 2, y0 - size, thick, size]
        })
      } else if (s === 'rsi' && signals) {
        const y = (n: number) => y0 - (n / 100) * room
        pen.strokeStyle = inks.soft
        pen.lineWidth = 1
        pen.setLineDash([1, 4])
        pen.globalAlpha = alpha * 0.6
        for (const n of [70, 30]) {
          rule(0, y(n), right, y(n))
          scales.push([String(n), y(n), alpha])
        }
        pen.setLineDash([])
        path(signals.strength, y, HUES.rsi, alpha)
      } else if (signals) {
        const { gap, signal } = signals
        let most = 1e-12
        for (let i = from; i <= to; i++)
          most = Math.max(most, Math.abs(gap[i] ?? 0), Math.abs(signal[i] ?? 0))
        const y = (n: number) => y0 - room / 2 - (n / most) * (room / 2)
        both(alpha * 0.36, (i, up) => {
          const [g, m] = [gap[i], signal[i]]
          if (g === undefined || m === undefined || g >= m !== up) return undefined
          const [a1, a2] = [y(0), y(g - m)]
          return [x(i) - thick / 2, Math.min(a1, a2), thick, Math.max(1, Math.abs(a1 - a2))]
        })
        path(gap, y, HUES.macd, alpha)
        path(signal, y, HUES.signal, alpha)
      }
    }
    if (signals && lit.bol > 0.02) {
      const alpha = lit.bol * E * Q
      pen.globalAlpha = alpha * 0.07
      pen.fillStyle = HUES.bol
      pen.beginPath()
      let on = false
      for (let i = from; i <= to; i++) {
        const n = signals.over[i]
        if (n === undefined) continue
        if (on) pen.lineTo(x(i), level(n))
        else pen.moveTo(x(i), level(n))
        on = true
      }
      for (let i = to; i >= from; i--) {
        const n = signals.under[i]
        if (n !== undefined) pen.lineTo(x(i), level(n))
      }
      pen.fill()
      path(signals.over, level, HUES.bol, alpha * 0.8, 1.2)
      path(signals.under, level, HUES.bol, alpha * 0.8, 1.2)
    }

    // Each opens out of what it ended at. Those that are as far and of one colour are drawn as one.
    let most: { usd: number; x: number } | undefined
    let least: { usd: number; x: number } | undefined
    const alike = new Map<string, number[]>()
    for (let i = from; i <= to; i++) {
      const b = bar(i)
      const here = x(i)
      if (here > -thick && here < right + thick) {
        if (!most || b.high > most.usd) most = { usd: b.high, x: here }
        if (!least || b.low < least.usd) least = { usd: b.low, x: here }
      }
      const o = Math.round(opened(i) * OPENS) / OPENS
      if (!o) continue
      const key = `${o} ${b.volume ? (b.close >= b.open ? 'up' : 'down') : 'none'}`
      const list = alike.get(key)
      if (list) list.push(i)
      else alike.set(key, [i])
    }
    for (const [key, list] of alike) {
      const [far, tone] = key.split(' ')
      const o = Number(far)
      const none = tone === 'none'
      const hue = none ? inks.soft : tone === 'up' ? inks.up : inks.down
      // It starts as the line, in its black, and takes its colour on the way.
      for (const [colour, alpha] of o < 0.7
        ? ([
            [inks.ink, 1 - o / 0.7],
            [hue, o / 0.7],
          ] as const)
        : ([[hue, 1]] as const)) {
        pen.globalAlpha = clamp(o * 3) * (none ? 0.45 : 1) * alpha
        pen.fillStyle = pen.strokeStyle = colour
        pen.lineWidth = clamp(thick * 0.2, 1, 1.6)
        const size = thick * mix(0.35, 1, o)
        if (!none) {
          pen.beginPath()
          for (const i of list) {
            const [b, c] = [bar(i), level(bar(i).close)]
            pen.moveTo(x(i), mix(c, level(b.high), o))
            pen.lineTo(x(i), mix(c, level(b.low), o))
          }
          pen.stroke()
        }
        pen.beginPath()
        for (const i of list) {
          const [b, c] = [bar(i), level(bar(i).close)]
          const [y1, y2] = [
            mix(c, level(Math.max(b.open, b.close)), o),
            mix(c, level(Math.min(b.open, b.close)), o),
          ]
          const high = Math.max(1.6, y2 - y1)
          pen.roundRect(
            x(i) - size / 2,
            (y1 + y2) / 2 - high / 2,
            size,
            high,
            Math.min(2.6, thick / 3, high / 2),
          )
        }
        pen.fill()
      }
    }
    if (signals && lit.ma > 0.02) path(signals.mean, level, HUES.ma, lit.ma * E * Q, 1.8)
    pen.restore()
    font(11)
    pen.fillStyle = inks.soft
    for (const [says, y, alpha] of scales) {
      pen.globalAlpha = alpha
      write(says, w - 10, y, 'right')
    }
    const alpha = clamp((fold - 0.6) / 0.4) * Q * (finger ? 0 : 1) * (1 - o.A)
    if (differ(most?.usd, least?.usd)) {
      mark('high', most, level(most?.usd ?? 0) - 13, right, alpha)
      mark('low', least, level(least?.usd ?? 0) + 14, right, alpha)
    }

    // The last price: a dotted line to its tag.
    const good = newestBar.close >= newestBar.open
    if (lastY > 0 && lastY < foot + 6) {
      pen.globalAlpha = E * Q * 0.75
      pen.strokeStyle = good ? inks.up : inks.down
      pen.lineWidth = 1.1
      pen.setLineDash([1, 4.5])
      rule(0, lastY, right + 4, lastY)
      pen.setLineDash([])
    }
    pen.globalAlpha = 1
    const y = clamp(lastY, 14, foot + 4)
    const shows =
      clamp((fold - 0.5) * 2) * Q * (curl === undefined ? 1 : clamp((Math.abs(y - curl) - 18) / 8))
    stage.put('tag', { x: good ? 1 : -1, y, shows })
  }

  /** Its price and its moment, in two pills at the edges. */
  function underFinger(o: {
    across: (at: number) => number
    when: (x: number) => number
    v: View
    top: number
    foot: number
    right: number
  }) {
    if (!finger) return
    const i = barAt(bars, step, o.when(finger.x))
    const at = bars[i]?.at ?? 0
    const x = o.across(at + msOf(step) / 2)
    const y = clamp(finger.y, o.top - 10, o.foot + 4)
    finger.snap = x
    pen.globalAlpha = 0.55
    pen.strokeStyle = inks.ink
    pen.lineWidth = 1
    pen.setLineDash([1, 4])
    rule(x, 14, x, h - BARS.studies - 24)
    rule(0, y, o.right, y)
    pen.setLineDash([])
    pen.globalAlpha = 1
    pill(stage.plain(o.v.high - ((y - o.top) / (o.foot - o.top)) * (o.v.high - o.v.low)), w - 6, y, true)
    pill(stage.moment(at, step), clamp(x, 58, w - 58), h - BARS.studies - 12, false)
    if (finger.bar !== i) {
      if (finger.bar !== undefined) stage.tap()
      finger.bar = i
    }
  }

  let told = ''
  function tell(at: number | undefined, dot: string | undefined) {
    const bar = kind === 'bars' && finger?.bar !== undefined ? bars[finger.bar] : undefined
    let seen: Seen | undefined
    if (bar) seen = { usd: bar.close, at: bar.at, bar }
    else if (at !== undefined && line) {
      const { points: p } = line
      const i = p.findIndex(([t]) => t >= at)
      seen = { usd: (p[i < 0 ? p.length - 1 : i] as Point)[1], at }
    }
    if (seen && dot) seen.dot = dot
    const key = seen ? `${seen.usd} ${seen.at} ${dot}` : ''
    if (key === told) return
    told = key
    stage.says(seen)
  }

  // ---- What the page asks of it ------------------------------------------------------------------------------------------------
  /**
   * Another line. The first one rises out of the waves, and each after it bends out of the one before. `same`: only its
   * end is newer.
   */
  function setLine(points: readonly Point[], same?: boolean) {
    if (points.length < 2) return
    const p = softened(fewer(points, wide() ? 150 : 76))
    const all = p.map(([, y]) => y)
    const [foot, top] = [Math.min(...all), Math.max(...all)]
    const range = Math.max(top - foot, top * FLAT[steady ? 1 : 0])
    const middle = (top + foot) / 2
    if (fold < 0.6 && !(same && line)) {
      was = shown.length ? shown.slice() : undefined
      bend = still ? 1 : 0
    }
    lines++
    line = {
      points: p,
      ...{ from: (p[0] as Point)[0], to: (p.at(-1) as Point)[0] },
      ...{ low: middle - range / 2, high: middle + range / 2 },
      ...{ first: (points[0] as Point)[1], top, foot },
    }
    wake()
  }
  function takeBars(list: Bar[], its: Step, afresh: boolean) {
    bars = list
    step = its
    signals = signalsOf(list.map((b) => b.close))
    if (!afresh) return
    live = undefined
    many = fits()
    end = edge = newest()
    ;[low, high] = reach()
  }
  return {
    wake,
    size(wide: number, high: number) {
      const other = wide !== w
      ;[w, h] = [wide, high]
      if (bars.length && other) {
        many = fits()
        end = newest()
      }
      wake(200)
    },
    /** The theme changed, or the coin's colour did. */
    recolour() {
      inks = stage.inks()
      wake(100)
    },
    /** It's money that's meant to stand still, so a small step is drawn as a small one. */
    steady(yes: boolean) {
      steady = yes
      wake(400)
    },
    dots(list: readonly Dot[]) {
      dots = list
      wake(200)
    },
    line: setLine,
    /** Candles of a length. Those of another one take their place halfway through a blink. */
    bars(list: Bar[], its: Step) {
      if (list.length < 2) return
      const same = its === step && bars.length > 0
      if (same || !bars.length || fold < 0.05) takeBars(list, its, !same)
      else {
        swap = 0
        next = () => takeBars(list, its, true)
      }
      wake()
    },
    kind(to: 'line' | 'bars') {
      if (to === kind) return
      kind = to
      finger = undefined
      glide = 0
      wake()
    },
    studies(on: readonly Study[]) {
      studies = on
      wake()
    },
    /** What they asked for isn't here yet. */
    waits(yes: boolean) {
      if (!!waits === yes) return
      waits = yes ? performance.now() : 0
      wake()
    },
    /** A finger or the mouse is there. Without one it's now again. */
    touch(x?: number, y = 0) {
      if (aims) return
      finger = x === undefined || (kind === 'bars' && x > barsWide()) ? undefined : { ...finger, x, y }
      wake()
    },
    get touched() {
      return finger?.x
    },
    /** Pulled by so many pixels. */
    pull(by: number) {
      if (aims) return
      end -= (by * many * msOf(step)) / barsWide()
      limit()
      wake()
    },
    /** Let go of at this speed, in pixels for each millisecond. */
    let(speed: number) {
      glide = (speed * many * msOf(step)) / barsWide()
      wake()
    },
    /** More candles or fewer, and what's at `x` stays there. */
    zoom(by: number, x: number) {
      if (aims) return
      const [long, f] = [msOf(step), clamp(x / barsWide())]
      const at = end - many * long * (1 - f)
      many = clamp(many * by, 14, barsWide() / 2.6)
      end = at + many * long * (1 - f)
      glide = 0
      limit()
      wake()
    },
    toNow() {
      const [from, to, start] = [end, newest(), performance.now()]
      glide = 0
      const go = (now: number) => {
        const part = still ? 1 : clamp((now - start) / 420)
        end = mix(from, to, out(part))
        wake(120)
        if (part < 1 && !over) stage.soon(go)
      }
      stage.soon(go)
    },
    /** One candle to the side, or a part of the line. For the arrow keys. */
    step(way: -1 | 1) {
      if (aims) return
      if (kind === 'line') {
        const right = w - LINE.end
        finger = { x: clamp((finger?.x ?? right) + (way * right) / 60, 0, right), y: 0 }
      } else {
        const x = finger ? finger.x + (way * barsWide()) / many : barsWide() - 24
        if (x < 0 || x > barsWide()) {
          end += way * msOf(step) * 3
          limit()
        } else finger = { ...finger, x, y: h / 3 }
      }
      wake()
    },
    rings(list: readonly Ring[]) {
      rings = list
      wake(200)
    },
    /** They're choosing a price: this one, and what it costs now. Nothing: they're done. `held`: a finger has it. */
    aim(to?: number, today = aim?.now ?? 0, held = false) {
      aims = to !== undefined && today > 0
      if (to !== undefined && today > 0) {
        finger = undefined
        glide = 0
        if (!aim || !aimed) {
          const tall =
            kind === 'bars' && bars.length ? [low, high] : [line?.foot ?? today, line?.top ?? today]
          const moves = ((tall[1] as number) - (tall[0] as number)) / today
          wants = steady ? 0.03 : clamp(moves * 2.6, 0.1, 0.6)
          room = wants
        }
        // Farther than there's room for, and the graph steps back further. Never under a finger, and it doesn't come
        // nearer until they're done.
        const far = Math.abs(to / today - 1)
        if (!held && far > wants * 0.92) wants = Math.min(FARTHEST, far * 1.18)
        aim = { to, now: today }
      }
      wake()
    },
    /** What matters to their trade now. A price that isn't among them anymore goes. */
    pins(to: Pins | undefined) {
      const list = to?.list ?? []
      for (const [id, p] of pins) p.on = list.some((x) => x.id === id)
      for (const is of list) {
        const p = pins.get(is.id)
        if (p) Object.assign(p, { is, on: true, at: p.shows ? p.at : is.usd })
        else pins.set(is.id, { is, on: true, at: is.usd, shows: 0, y: 0 })
      }
      // The first time it steps back there's nothing to go on from.
      if (to?.sees && !sees && !steps) sight.line = sight.bars = undefined
      sees = to?.sees
      locks = to?.held ? (locks ?? { low: scale.low, high: scale.high }) : undefined
      wake(200)
    },
    /** How high the name of one of them stands. */
    pinAt: (id: Pin['id']) => pins.get(id)?.y,
    /** The price at this height. It can be dragged as far as there's graph. */
    priceAt: (y: number) => scale.high - (clamp(y, NEAR_EDGE, h - NEAR_EDGE) - scale.top) * scale.per,
    /** How high the handle for a price stands. */
    heightOf: (usd: number) => clamp(scale.top + (scale.high - usd) / scale.per, NEAR_EDGE, h - NEAR_EDGE),
    /** Older ones are wanted: this many candles are left before the oldest. */
    get left() {
      return bars.length
        ? (end - many * msOf(step) - (bars[0]?.at ?? 0)) / msOf(step)
        : Number.POSITIVE_INFINITY
    },
    stop() {
      over = true
    },
  }
}
