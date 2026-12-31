/**
 * The woven ring that says how much time is left: three threads round a circle, as on a banknote. Under a finger they open
 * and swing back. While Stellar decides, a piece of it goes round.
 */
import type { Board, Drawing } from './board-of.ts'

export interface RingIs {
  /** How much of it is there, from none to all of it. */
  full: number
  /** The price to beat is made of five minutes, so that ring has five parts. */
  parts?: boolean
  /** Nobody knows how long this takes. */
  turns?: boolean
  way?: 'up' | 'down' | undefined
}
export interface RoundRing extends Drawing {
  wake(): void
}

const [THREADS, WAVES] = [3, 16]
/** Of a circle that's 64 across: how far out it is, how far a thread swings, and how wide it's drawn. */
const [ACROSS, FAR, SWINGS, WIDE] = [64, 28, 2.3, 1.35]
/** How far they open under a finger, and what pulls them back. */
const [OPENS, PULL, HELD, FREE] = [4.4, 420, 16, 6.5]
const ALL = 2 * Math.PI
/** Milliseconds between two looks at the time. */
const QUIET = 400

export function makeRing(on: Board, is: () => RingIs | undefined): RoundRing {
  const { pen } = on
  let ink = on.inks()
  let [size, last, asked, over] = [0, 0, false, false]
  const twist = { at: 0, by: 0, goes: 0, held: false }
  let waits: ReturnType<typeof setTimeout> | undefined
  const step = ALL / (on.coarse ? 160 : 280)

  const threads = (from: number, to: number) => {
    const scale = size / ACROSS
    for (let k = 0; k < THREADS; k++) {
      pen.beginPath()
      const put = (a: number, first: boolean) => {
        const far = Math.atan2(Math.sin(a - twist.at), Math.cos(a - twist.at))
        const swings = SWINGS + (twist.by ? twist.by * Math.exp(-((far / 0.62) ** 2)) : 0)
        const out = (FAR + swings * Math.sin(WAVES * a + (k * ALL) / THREADS)) * scale
        // It begins at the top.
        const [x, y] = [size / 2 + out * Math.sin(a), size / 2 - out * Math.cos(a)]
        if (first) pen.moveTo(x, y)
        else pen.lineTo(x, y)
      }
      put(from, true)
      for (let a = from + step; a < to; a += step) put(a, false)
      put(to, false)
      pen.stroke()
    }
  }
  const draw = (ms: number) => {
    const now = is()
    if (!size || !now) return false
    const dt = Math.min(50, Math.max(0, ms - last)) / 1_000
    last = ms
    if (twist.held || twist.by || twist.goes)
      for (let left = dt; left > 0; left -= 1 / 120) {
        const pull = ((twist.held ? OPENS : 0) - twist.by) * PULL - twist.goes * (twist.held ? HELD : FREE)
        twist.goes += pull / 120
        twist.by += twist.goes / 120
      }
    if (!twist.held && Math.abs(twist.by) < 0.03 && Math.abs(twist.goes) < 0.4) twist.by = twist.goes = 0
    pen.clearRect(0, 0, size, size)
    pen.globalAlpha = 1
    pen.setLineDash([])
    pen.lineCap = pen.lineJoin = 'round'
    pen.lineWidth = (WIDE * size) / ACROSS
    pen.strokeStyle = ink.ghost
    threads(0, ALL)
    pen.strokeStyle = now.way === 'up' ? ink.good : now.way === 'down' ? ink.bad : ink.ink
    const full = Math.max(0, Math.min(1, now.full))
    if (now.turns) {
      const from = on.still ? 0 : ((ms % 1_500) / 1_500) * ALL
      threads(from, from + 0.3 * ALL)
    } else if (now.parts)
      for (let k = 0; k < 5; k++) {
        const part = Math.max(0, Math.min(1, full * 5 - k)) * 0.18
        if (part > 0) threads((k / 5) * ALL, (k / 5 + part) * ALL)
      }
    else if (full > 0) threads(0, full * ALL)
    return (!!now.turns && !on.still) || twist.held || !!twist.by || !!twist.goes
  }
  const ask = () => {
    if (asked || over) return
    asked = true
    clearTimeout(waits)
    on.soon((ms) => {
      asked = false
      if (over) return
      const moves = draw(ms)
      if (moves && !on.coarse) return ask()
      waits = setTimeout(ask, moves ? 16 : QUIET)
    })
  }
  return {
    size(wide, high) {
      size = Math.min(wide, high)
      ask()
    },
    recolour() {
      ink = on.inks()
      ask()
    },
    wake: ask,
    over(x, y) {
      if (on.still) return
      if (!twist.held) on.tap()
      twist.held = true
      twist.at = Math.atan2(x - size / 2, size / 2 - y)
      ask()
    },
    gone() {
      twist.held = false
      ask()
    },
    stop() {
      over = true
      clearTimeout(waits)
    },
  }
}
