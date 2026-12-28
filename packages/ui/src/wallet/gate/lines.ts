/**
 * The two lines of our mark tell what the wallet does. They're woven round your coin, they become the way a payment
 * goes, they cross for a swap, one rises for what's earned, and they close round the passkey. Everything here is only a
 * question of how long a scene has been on, so any moment of it can be drawn by itself.
 *
 * It's drawn in a square of 300. All lines wind the same way, so one bends into the next like a wire.
 */
export type Point = readonly [x: number, y: number]
export type Line = readonly Point[]
export type ThingId = 'xlm' | 'usdc' | 'you' | 'them' | 'glad' | 'pass' | 'key'
/** Where something stands, how large it is, and how far it's turned. */
export interface Pose {
  x: number
  y: number
  is: number
  turn: number
}
export interface Moment {
  a: Line
  b: Line
  /** How large the woven ring is, or 0 when they aren't woven. */
  woven: number
  /** How far the second goes over the first where they meet, from 0 to 1. */
  tight: number
  thick: number
  /** What isn't named isn't there. */
  things: Partial<Record<ThingId, Pose>>
}
/** Red, green and blue. */
export type Rgb = readonly [number, number, number]
export interface Tale {
  a: Rgb
  b: Rgb
  at: (ms: number) => Moment
  /** Nothing moves after this. */
  rests: number
}

const POINTS = 192
export const clamp = (n: number) => Math.min(1, Math.max(0, n))
const mix = (a: number, b: number, part: number) => a + (b - a) * part
/** How far something is between two moments: it starts and stops gently. */
export const glides = (ms: number, from: number, to: number) => {
  const p = clamp((ms - from) / (to - from))
  return p * p * p * (p * (p * 6 - 15) + 10)
}
/** It lands: a little too far, and back. */
export const lands = (ms: number, from: number, takes = 520) => {
  const p = clamp((ms - from) / takes)
  return p === 0 ? 0 : 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2
}
/** A small knock that fades. */
export const knock = (ms: number, at: number) =>
  ms < at ? 0 : Math.exp(-(ms - at) / 130) * Math.sin((ms - at) / 42)

/** Points that stand equally far from each other, so what travels on it does so evenly. */
function even(line: (u: number) => Point): (u: number) => Point {
  const many = 600
  const all = Array.from({ length: many + 1 }, (_, i) => line(i / many))
  const far = [0]
  for (let i = 1; i <= many; i++) {
    const [p, q] = [all[i - 1] as Point, all[i] as Point]
    far.push((far[i - 1] as number) + Math.hypot(q[0] - p[0], q[1] - p[1]))
  }
  const whole = far[many] as number
  return (u) => {
    const to = clamp(u) * whole
    let [low, high] = [0, many]
    while (high - low > 1) {
      const middle = (low + high) >> 1
      if ((far[middle] as number) < to) low = middle
      else high = middle
    }
    const [p, q] = [all[low] as Point, all[high] as Point]
    const part = (to - (far[low] as number)) / Math.max(1e-6, (far[high] as number) - (far[low] as number))
    return [mix(p[0], q[0], part), mix(p[1], q[1], part)]
  }
}
/** As much of it as is there yet. Never nothing: a wire that short still has a direction. */
const along = (line: (u: number) => Point, much = 1): Line =>
  Array.from({ length: POINTS }, (_, i) => line((i / (POINTS - 1)) * Math.max(0.002, much)))

/* ---- Woven, as in our icon: four waves round, and how deep they are ---- */
const [WAVES, DEEP] = [4, 0.24]
const woven = (way: 1 | -1) =>
  along(
    even((u) => {
      // It begins at the lower left, where a payment does, and goes on to the right.
      const a = Math.PI * 0.75 - u * Math.PI * 2
      const r = 1 + way * DEEP * Math.cos(WAVES * a)
      return [r * Math.cos(a), r * Math.sin(a)]
    }),
  )
export const [RING, OTHER] = [woven(1), woven(-1)]
export const placed = (ring: Line, radius: number, turn = 0): Line => {
  const [c, s] = [Math.cos(turn) * radius, Math.sin(turn) * radius]
  return ring.map(([x, y]) => [150 + x * c - y * s, 150 + x * s + y * c])
}
/** How large it is in the icon a phone shows first, and how large it stands here. */
export const [SMALL, LARGE] = [33, 112]
const ICON = 4.6 / 19.4
export const [THICK, WIRE] = [19, 16]

/* ---- The way a payment goes ---- */
const [YOU, THEM, LOW] = [42, 258, 212]
const smooth = (p: number) => clamp(p) ** 2 * (3 - 2 * clamp(p))
const path = even((u) => {
  const r = 70 * smooth(u / 0.4) * smooth((1 - u) / 0.4)
  const round = smooth((u - 0.12) / 0.76) * Math.PI * 2
  return [mix(YOU, THEM, u) + r * Math.sin(round), LOW - r + r * Math.cos(round)]
})
/* ---- Two that change places: one goes over, the other under ---- */
const [WIDE, HIGH] = [88, 88]
const over = even((u) => [150 + WIDE * Math.cos(u * Math.PI), 150 - HIGH * Math.sin(u * Math.PI)])
const under = even((u) => [150 - WIDE * Math.cos(u * Math.PI), 150 + HIGH * Math.sin(u * Math.PI)])
/* ---- What's kept, and what it becomes ---- */
const GROUND = 252
const kept = (u: number): Point => [mix(8, 292, u), GROUND]
const grows = even((u) => [mix(8, 292, u), GROUND - 112 * smooth((u - 0.1) / 0.74)])
/** Where a round thing stands that rolls on it. */
const onto = (u: number, far: number): Point => {
  const [p, q] = [grows(u - 0.01), grows(u + 0.01)]
  const long = Math.hypot(q[0] - p[0], q[1] - p[1])
  const [x, y] = grows(u)
  return [x + ((q[1] - p[1]) / long) * far, y - ((q[0] - p[0]) / long) * far]
}

const still = (x: number, y: number, is = 1, turn = 0): Pose => ({ x, y, is, turn })
export const DARK: Rgb = [23, 22, 15]
const WHITE: Rgb = [255, 255, 255]
const YELLOW: Rgb = [255, 216, 31]
/** How wide the dollar coin is, half of it. The same number is in welcome.css. */
const COIN = 54

/** How long our icon lies still, and by when it's open. */
export const [LIES, OPEN] = [260, 1480]
const wire = { woven: 0, tight: 0, thick: WIRE }

/** Money on its way from whoever sent it. `lands`, `home`: when it's with them, or back. */
const sending = (
  how: (ms: number) => { gone: number; lands?: number; home?: number },
  rests: number,
): Tale => ({
  a: YELLOW,
  b: WHITE,
  rests,
  at: (ms) => {
    const { gone, lands: at, home } = how(ms)
    const there = lands(ms, at ?? home ?? ms, 480)
    const glad = at !== undefined && ms > at + 60 ? 1 + 0.16 * knock(ms, at + 60) : 0
    const [x, y] = path(gone)
    return {
      ...wire,
      a: along(path, gone),
      b: along(path),
      things: {
        you: still(YOU, LOW, lands(ms, 120)),
        them: still(THEM, LOW, glad ? 0 : lands(ms, 240)),
        glad: still(THEM, LOW, glad),
        usdc: still(
          mix(x, (home ? YOU : THEM) + 36, there),
          mix(y, LOW - 38, there),
          mix(home ? 1 : clamp(gone / 0.09), 0.52, there),
          gone * 720,
        ),
      },
    }
  },
})

/* ---- Before an address switches: it stands left, and what holds it right ---- */
const [FACE, HOLDS] = [70, 236]
const hangs = even((u) => [mix(FACE, HOLDS, u), 150 + 15 * Math.sin(u * Math.PI * 2)])
const [UP, DOWN] = [-1, 1].map((way) =>
  even((u) => [mix(HOLDS, FACE, u), 150 + way * 62 * Math.sin(u * Math.PI)]),
) as [(u: number) => Point, (u: number) => Point]
/** Once round everything: straight above and below, and round at both ends. */
const [LONG, TALL] = [70, 74]
const round = even((u) => {
  const all = 4 * LONG + 2 * Math.PI * TALL
  let far = u * all
  if (far < 2 * LONG) return [150 - LONG + far, 150 + TALL]
  far -= 2 * LONG
  if (far < Math.PI * TALL)
    return [150 + LONG + TALL * Math.sin(far / TALL), 150 + TALL * Math.cos(far / TALL)]
  far -= Math.PI * TALL
  if (far < 2 * LONG) return [150 + LONG - far, 150 - TALL]
  far -= 2 * LONG
  return [150 - LONG - TALL * Math.sin(far / TALL), 150 - TALL * Math.cos(far / TALL)]
})
/** Everything they have is there from the first moment and stays there, and the new key's line goes round it. */
const keeping = (one: boolean): Tale => ({
  a: YELLOW,
  b: YELLOW,
  rests: 2200,
  at: (ms) => {
    const line = along(round, glides(ms, 500, 1800))
    const knocks = 1 + 0.08 * knock(ms, 1820)
    return {
      ...wire,
      a: line,
      b: line,
      things: one
        ? { you: still(105, 150, 1.25 * knocks), usdc: still(205, 150, 0.7 * knocks) }
        : {
            xlm: still(58, 150, 0.56 * knocks),
            you: still(150, 150, 1.25 * knocks),
            usdc: still(242, 150, 0.62 * knocks),
          },
    }
  },
})
/** Each yes in their wallet is one line to the address. */
const signing = (once: boolean): Tale => ({
  a: YELLOW,
  b: WHITE,
  rests: once ? 1600 : 2500,
  at: (ms) => {
    const a = along(once ? (u) => hangs(1 - u) : UP, glides(ms, 500, 1250))
    return {
      ...wire,
      a,
      b: once ? a : along(DOWN, glides(ms, 1400, 2150)),
      things: {
        you: still(FACE, 150, 1.25 * (1 + 0.08 * knock(ms, 1260) + (once ? 0 : 0.08 * knock(ms, 2160)))),
        them: still(HOLDS, 150, 1.15),
      },
    }
  },
})

export const TALES = {
  /** Our icon winds open, your coin comes to stand in it, and the lines draw close round it. */
  hello: {
    a: DARK,
    b: WHITE,
    rests: OPEN + 420,
    at: (ms) => {
      const open = glides(ms, LIES, OPEN)
      const radius = mix(SMALL, LARGE, open) + 9 * Math.sin(Math.PI * glides(ms, OPEN - 420, OPEN + 420))
      const turn = (open - 1) * Math.PI
      return {
        a: placed(RING, radius, turn),
        b: placed(OTHER, radius, turn),
        woven: radius,
        tight: 1,
        thick: mix(SMALL * ICON, THICK, open),
        things: { xlm: still(150, 150, lands(ms, LIES + 700, 640)) },
      }
    },
  },
  /** The coin leaves you, rides the line, and lands with them. */
  pay: {
    a: YELLOW,
    b: WHITE,
    rests: 3000,
    at: (ms) => {
      const gone = glides(ms, 800, 2350)
      const there = lands(ms, 2320, 480)
      const [x, y] = path(gone)
      const glad = ms > 2380 ? 1 + 0.16 * knock(ms, 2380) : 0
      return {
        ...wire,
        a: along(path, gone),
        b: along(path),
        things: {
          you: still(YOU, LOW, lands(ms, 220)),
          them: still(THEM, LOW, glad ? 0 : lands(ms, 340)),
          glad: still(THEM, LOW, glad),
          // It turns as a coin does that rolls, and stands upright when it's there.
          usdc: still(
            mix(x, THEM + 36, there),
            mix(y, LOW - 38, there),
            mix(clamp(gone / 0.09), 0.52, there),
            gone * 720,
          ),
        },
      }
    },
  },
  swap: {
    a: DARK,
    b: WHITE,
    rests: 2400,
    at: (ms) => {
      const gone = glides(ms, 1000, 2300)
      return {
        ...wire,
        a: along(over),
        b: along(under),
        things: {
          xlm: still(...over(1 - gone), 1.02 * lands(ms, 160)),
          usdc: still(...under(1 - gone), 1.13 * lands(ms, 260)),
        },
      }
    },
  },
  /** It rolls up the line that rises from what was put in, and there's more of it at the top. */
  earn: {
    a: YELLOW,
    b: WHITE,
    rests: 2700,
    at: (ms) => {
      const gone = glides(ms, 650, 2500)
      const u = mix(0.19, 0.82, gone)
      const is = mix(0.78, 1.16, gone)
      return {
        ...wire,
        a: along(grows, mix(0.3, 1, gone)),
        b: along(kept),
        things: { usdc: still(...onto(u, COIN * is + WIRE / 2), is, gone * 360) },
      }
    },
  },
  /** An ordinary key comes, touches the lines, and is thrown back. */
  safe: {
    a: WHITE,
    b: YELLOW,
    rests: 2900,
    at: (ms) => {
      const hits = 1650
      const shakes = 5 * knock(ms, hits)
      const comes = glides(ms, 850, hits)
      const back = clamp((ms - hits) / 760)
      return {
        a: placed(RING, 106 - shakes),
        b: placed(OTHER, 106 - shakes),
        woven: 106 - shakes,
        tight: glides(ms, 620, 900),
        thick: THICK,
        things: {
          pass: still(150, 150, lands(ms, 260)),
          key: {
            x: ms < hits ? mix(340, 278, comes) : 278 + 58 * back,
            y: ms < hits ? mix(-34, 28, comes) : 28 - 70 * back + 250 * back ** 2,
            is: lands(ms, 760) * (1 - glides(ms, hits + 420, hits + 760)),
            turn: ms < hits ? mix(-24, 0, comes) : 200 * back,
          },
        },
      }
    },
  },
  /** The address lets go of the old key, which falls, and holds on to the new one. */
  ends: {
    a: YELLOW,
    b: WHITE,
    rests: 2900,
    at: (ms) => {
      const falls = clamp((ms - 1000) / 620) ** 2
      return {
        ...wire,
        a: along(hangs, glides(ms, 1750, 2450)),
        b: along(hangs, 1 - glides(ms, 700, 1250)),
        things: {
          you: still(FACE, 150, 1.25 * (1 + 0.08 * knock(ms, 1240))),
          key: still(HOLDS, 150 + 130 * falls, 1.35 * (1 - glides(ms, 1300, 1620)), 70 * falls),
          pass: still(HOLDS, 150, 0.8 * lands(ms, 1560) * (1 + 0.1 * knock(ms, 2460))),
        },
      }
    },
  },
  stays: keeping(false),
  staysOne: keeping(true),
  signs: signing(false),
  signsOnce: signing(true),
  /* ---- What came by a link, for somebody who has no wallet yet ---- */
  /** It left whoever sent it, and stands still halfway: it's at the link until somebody takes it. */
  waits: sending((ms) => ({ gone: 0.5 * glides(ms, 600, 1750) }), 1750),
  /** It's theirs. */
  lands: sending((ms) => ({ gone: mix(0.5, 1, glides(ms, 300, 1300)), lands: 1260 }), 2000),
  /** Somebody has it already. */
  over: sending(() => ({ gone: 1, lands: -1000 }), 1000),
  /** It's with whoever sent it again. */
  back: sending((ms) => ({ gone: 0.5 * (1 - glides(ms, 500, 1500)), home: 1460 }), 2000),
  /** Whoever asks draws the line, all the way to them. */
  asks: {
    a: WHITE,
    b: WHITE,
    rests: 2100,
    at: (ms) => {
      const line = along((u) => path(1 - u), glides(ms, 400, 1500))
      return {
        ...wire,
        a: line,
        b: line,
        things: {
          them: still(THEM, LOW, lands(ms, 160)),
          you: still(YOU, LOW, lands(ms, 300)),
          usdc: still(150, LOW - 140, lands(ms, 1420, 600)),
        },
      }
    },
  },
} satisfies Record<string, Tale>
export type TaleId = keyof typeof TALES

/** A line as a wire: its middle, how long each part is, and which way each one points. */
function bent(line: Line) {
  const [turns, first]: [number[], Point] = [[], line[0] as Point]
  let [long, x, y] = [0, first[0], first[1]]
  for (let i = 1; i < POINTS; i++) {
    const [p, q] = [line[i - 1] as Point, line[i] as Point]
    const [dx, dy] = [q[0] - p[0], q[1] - p[1]]
    const before = turns[i - 2] ?? 0
    const to = Math.atan2(dy, dx)
    turns.push(to + Math.PI * 2 * Math.round((before - to) / (Math.PI * 2)))
    long += Math.hypot(dx, dy)
    x += q[0]
    y += q[1]
  }
  return { turns, step: long / (POINTS - 1), x: x / POINTS, y: y / POINTS }
}
function bends(from: Line, to: Line, part: number): Line {
  const [f, t] = [bent(from), bent(to)]
  const half = POINTS >> 1
  // The same direction can be said a whole turn apart. The nearest one is meant.
  const round =
    Math.PI * 2 * Math.round(((f.turns[half] as number) - (t.turns[half] as number)) / (Math.PI * 2))
  const step = mix(f.step, t.step, part)
  const all: [number, number][] = [[0, 0]]
  let [x, y, sx, sy] = [0, 0, 0, 0]
  for (let i = 0; i < POINTS - 1; i++) {
    const turn = mix(f.turns[i] as number, (t.turns[i] as number) + round, part)
    x += Math.cos(turn) * step
    y += Math.sin(turn) * step
    sx += x
    sy += y
    all.push([x, y])
  }
  const [mx, my] = [mix(f.x, t.x, part) - sx / POINTS, mix(f.y, t.y, part) - sy / POINTS]
  return all.map(([px, py]) => [px + mx, py + my])
}
/** Somewhere between what was drawn last and what's to be drawn. */
export function between(was: Moment, is: Moment, part: number): Moment {
  if (part >= 1) return is
  const things: Moment['things'] = {}
  for (const id of new Set([...Object.keys(was.things), ...Object.keys(is.things)]) as Set<ThingId>) {
    const [from, to] = [was.things[id], is.things[id]]
    if (from && from.is > 0.01 && to)
      things[id] = {
        x: mix(from.x, to.x, part),
        y: mix(from.y, to.y, part),
        // It was there already, so it doesn't come again.
        is: mix(from.is, to.is, part),
        turn: mix(from.turn % 360, to.turn, part),
      }
    else if (to) things[id] = to
    // It goes where it stood, and well before the lines have arrived.
    else if (from) things[id] = { ...from, is: from.is * (1 - clamp(part * 2.6)) }
  }
  return {
    a: bends(was.a, is.a, part),
    b: bends(was.b, is.b, part),
    woven: was.woven && is.woven ? mix(was.woven, is.woven, part) : 0,
    tight: Math.min(was.tight, is.tight),
    thick: mix(was.thick, is.thick, part),
    things,
  }
}
export const blend = (from: Rgb, to: Rgb, part: number): Rgb => [
  mix(from[0], to[0], part),
  mix(from[1], to[1], part),
  mix(from[2], to[2], part),
]

/** A line, or the part of it that's there yet. */
export function drawn(line: Line, much = 1): string {
  const to = clamp(much) * (line.length - 1)
  if (to <= 0) return ''
  let d = ''
  for (let i = 0; i <= to; i++) d += said(line[i] as Point, i)
  const [p, q] = [line[Math.floor(to)] as Point, line[Math.ceil(to)] as Point]
  return `${d}${said([mix(p[0], q[0], to % 1), mix(p[1], q[1], to % 1)], 1)}`
}
const said = ([x, y]: Point, i: number) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`
/** The parts of the second line that go over the first: every other time they meet, for as far as it's there. */
export function drawnOver(
  { b, woven: radius, tight, thick }: Pick<Moment, 'b' | 'woven' | 'tight' | 'thick'>,
  much = 1,
): string {
  if (!radius || tight < 0.02) return ''
  const last = POINTS - 1
  const far = (i: number) => Math.hypot((b[i] as Point)[0] - 150, (b[i] as Point)[1] - 150) - radius
  const [p, q] = [b[0] as Point, b[1] as Point]
  const reach = Math.round((thick * 1.15 * tight) / Math.max(0.1, Math.hypot(q[0] - p[0], q[1] - p[1])))
  let [d, met] = ['', 0]
  for (let i = 0; i < last; i++) {
    // They meet where it's as far from the middle as the ring is large.
    if (far(i) < 0 === far(i + 1) < 0 || met++ % 2 || i + reach > much * last) continue
    // Both ends of the ring are the same place.
    d += drawn(Array.from({ length: reach * 2 + 1 }, (_, k) => b[(i - reach + k + last) % last] as Point))
  }
  return d
}
