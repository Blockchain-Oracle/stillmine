/**
 * Threads that answer a finger. They part around it and swing back like strings, and a new price runs along them. It's a
 * sheet of small weights, each held by those beside it. Nothing is counted and nothing opens: it's for whoever waits.
 */

const [ACROSS, DOWN] = [74, 30]
/** Seconds between two looks, and the most it catches up with at once. */
const [STEP, LATE] = [1 / 120, 0.05]
/** How far a finger pushes, and how wide and how high around it, in pixels. */
const [REACH, WIDE, HIGH] = [34, 120, 72]
/** Under this many pixels nothing moves any more. */
const STILL = 0.06

export interface Threads {
  size(wide: number, high: number): void
  /** `strong`: a mouse that only passes over pushes less than a press. */
  touch(x: number, y: number, strong?: number): void
  let(): void
  /** A knock at one place that runs along them. */
  knock(x: number, y: number, by: number): void
  step(ms: number): void
  /** How far a thread that rests at this place has moved. */
  at(x: number, y: number): number
  readonly live: boolean
}

export function makeThreads(): Threads {
  const many = ACROSS * DOWN
  const [is, goes, pulls] = [new Float32Array(many), new Float32Array(many), new Float32Array(many)]
  let [sx, sy, left, live] = [1, 1, 0, false]
  let finger: { x: number; y: number; strong: number } | undefined

  const near = (x: number, y: number, each: (k: number, dx: number, dy: number) => void) => {
    const [first, last] = [
      Math.max(0, Math.floor((y - HIGH) / sy)),
      Math.min(DOWN - 1, Math.ceil((y + HIGH) / sy)),
    ]
    const [from, to] = [
      Math.max(1, Math.floor((x - WIDE) / sx)),
      Math.min(ACROSS - 2, Math.ceil((x + WIDE) / sx)),
    ]
    for (let r = first; r <= last; r++)
      for (let i = from; i <= to; i++) each(r * ACROSS + i, i * sx - x, r * sy - y)
  }
  const tick = (dt: number) => {
    const [along, over] = [(250 / sx) ** 2, (26 / sy) ** 2]
    for (let r = 0; r < DOWN; r++)
      for (let i = 1; i < ACROSS - 1; i++) {
        const k = r * ACROSS + i
        const u = is[k] as number
        const up = r ? (is[k - ACROSS] as number) : u
        const under = r < DOWN - 1 ? (is[k + ACROSS] as number) : u
        pulls[k] =
          along * ((is[k - 1] as number) + (is[k + 1] as number) - 2 * u) +
          over * (up + under - 2 * u) -
          330 * u -
          4.2 * (goes[k] as number)
      }
    for (let k = 0; k < many; k++) {
      goes[k] = (goes[k] as number) + (pulls[k] as number) * dt
      is[k] = (is[k] as number) + (goes[k] as number) * dt
    }
    const f = finger
    if (!f) return
    near(f.x, f.y, (k, dx, dy) => {
      const away = Math.max(0, REACH - Math.abs(dy) * 0.5) * f.strong * Math.exp(-((dx / 46) ** 2))
      if (away < 0.4) return
      const by = ((dy < 0 ? -away : away) - (is[k] as number)) * Math.min(1, dt * 34)
      is[k] = (is[k] as number) + by
      goes[k] = (goes[k] as number) * 0.8 + (by / dt) * 0.06
    })
  }
  return {
    size(wide, high) {
      sx = Math.max(1, wide) / (ACROSS - 1)
      sy = Math.max(1, high) / (DOWN - 1)
    },
    touch(x, y, strong = 1) {
      finger = { x, y, strong }
      live = true
    },
    let() {
      finger = undefined
    },
    knock(x, y, by) {
      live = true
      near(x, y, (k, dx, dy) => {
        goes[k] = (goes[k] as number) + by * 26 * Math.exp(-((dx / 20) ** 2) - (dy / 30) ** 2)
      })
    },
    step(ms) {
      if (!live) return
      left = Math.min(LATE, left + ms / 1_000)
      for (; left >= STEP; left -= STEP) tick(STEP)
      if (finger) return
      let most = 0
      for (let k = 0; k < many; k += 3)
        most = Math.max(most, Math.abs(is[k] as number), Math.abs(goes[k] as number) * 0.05)
      if (most > STILL) return
      live = false
      is.fill(0)
      goes.fill(0)
    },
    at(x, y) {
      if (!live) return 0
      const p = Math.max(0, Math.min(ACROSS - 1.001, x / sx))
      const q = Math.max(0, Math.min(DOWN - 1.001, y / sy))
      const [i, r] = [Math.floor(p), Math.floor(q)]
      const [f, g, k] = [p - i, q - r, r * ACROSS + i]
      const upper = (is[k] as number) * (1 - f) + (is[k + 1] as number) * f
      const under = (is[k + ACROSS] as number) * (1 - f) + (is[k + ACROSS + 1] as number) * f
      return upper * (1 - g) + under * g
    },
    get live() {
      return live
    },
  }
}
