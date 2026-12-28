/**
 * A cord that hangs from the header, made of our two lines. It sways and settles like a real one: a short tug only
 * swings it, and a full pull switches the light. A press does the pulling by itself.
 */
import { drawn, type Line, mix, type Point } from '@stillmine/ui/wires'
import { still } from './moves.ts'

/** How far it's pulled before it switches, and how much further it still gives. */
const [SWITCHES, GIVES] = [30, 78]
/** How often the lines go round each other, and how far they stand from the middle. */
const [TURNS, WIDE] = [2.5, 4.4]
const POINTS = 40

export interface Hung {
  /** Pulls it, as a hand would. */
  tug: () => void
  stop: () => void
}
export function hangs(cord: HTMLElement, switches: () => void): Hung {
  const knob = cord.querySelector('button') as HTMLButtonElement
  const lines = [...cord.querySelectorAll('path')] as [SVGPathElement, SVGPathElement, SVGPathElement]
  const long = () => (innerWidth < 380 ? 36 : innerWidth < 900 ? 46 : 60)
  let [x, y, vx, vy] = [0, 0, 0, 0]
  let [asked, then] = [0, 0]
  let held: { x: number; y: number; far: number } | undefined
  let [pulled, tugged, dragged] = [false, false, false]
  const all = new AbortController()
  const on = { signal: all.signal }

  function draw() {
    knob.style.transform = `translate(${x}px, ${y}px)`
    const far = Math.max(1, Math.hypot(x, y))
    // It hangs a little behind while it swings, and gets thinner while it's pulled.
    const [bx, by] = [x / 2 - vx * 0.014, y / 2 + Math.abs(vx) * 0.006]
    const wide = WIDE * Math.min(1.25, long() / far)
    const at = (u: number, way: number): Point => {
      const [a, b, c] = [(1 - u) ** 2, 2 * u * (1 - u), u * u]
      const ends = Math.min(1, u * 5, (1 - u) * 5)
      const out = (way * wide * ends * Math.sin(u * TURNS * Math.PI * 2)) / far
      return [b * bx + c * x - y * out, a * -2 + b * by + c * y + x * out]
    }
    const line = (way: number, from = 0, to = 1): Line =>
      Array.from({ length: POINTS }, (_, i) => at(mix(from, to, i / (POINTS - 1)), way))
    lines[0].setAttribute('d', drawn(line(1)))
    lines[1].setAttribute('d', drawn(line(-1)))
    // Every other time they meet, the first goes over.
    let over = ''
    for (let k = 1; k < TURNS * 2; k += 2)
      over += drawn(line(1, (k - 0.4) / (TURNS * 2), (k + 0.4) / (TURNS * 2)))
    lines[2].setAttribute('d', over)
  }
  function step(dt: number) {
    for (let t = dt; t > 0; t -= 0.004) {
      const h = Math.min(t, 0.004)
      vx += (-95 * x - 3.4 * vx) * h
      vy += (-330 * (y - long()) - 13 * vy) * h
      x += vx * h
      y += vy * h
      if (tugged && vy <= 0) {
        tugged = false
        switches()
      }
    }
  }
  function runs(now: number) {
    const dt = Math.min(0.032, (now - then) / 1000)
    then = now
    if (!held) step(dt)
    const rests = !held && Math.hypot(vx, vy) < 3 && Math.hypot(x, y - long()) < 0.3
    if (rests) [x, y, vx, vy] = [0, long(), 0, 0]
    draw()
    asked = rests ? 0 : requestAnimationFrame(runs)
  }
  function goes() {
    if (still()) {
      ;[x, y, vx, vy] = [0, long(), 0, 0]
      return draw()
    }
    if (asked) return
    then = performance.now()
    asked = requestAnimationFrame(runs)
  }

  function follows(e: PointerEvent) {
    if (!held) return
    const { left, top } = cord.getBoundingClientRect()
    const [toX, toY] = [e.clientX - left - held.x, Math.max(12, e.clientY - top - held.y)]
    const to = Math.hypot(toX, toY)
    const more = Math.max(0, to - long())
    const far = Math.min(to, long()) + GIVES * (1 - Math.exp(-more / GIVES))
    const [was, wasY] = [x, y]
    ;[x, y] = [(toX / to) * far, (toY / to) * far]
    // What it carries on with when they let go.
    ;[vx, vy] = [mix(vx, (x - was) * 60, 0.3), mix(vy, (y - wasY) * 60, 0.3)]
    held.far = Math.max(held.far, Math.hypot(x, y - long()))
    if (pulled || far - long() < SWITCHES) return
    pulled = true
    navigator.vibrate?.(9)
    switches()
  }
  knob.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button || still()) return
      const { left, top } = cord.getBoundingClientRect()
      held = { x: e.clientX - left - x, y: e.clientY - top - y, far: 0 }
      pulled = false
      knob.setPointerCapture(e.pointerId)
      goes()
    },
    on,
  )
  knob.addEventListener('pointermove', follows, on)
  const lets = () => {
    // It was only touched, so the press that comes now pulls it. If it was dragged, that press isn't one.
    dragged = !!held && held.far > 5
    held = undefined
  }
  knob.addEventListener('pointerup', lets, on)
  knob.addEventListener('pointercancel', lets, on)
  // It gives a little when somebody comes near, so it's clear that it can be pulled.
  knob.addEventListener(
    'pointerenter',
    (e) => {
      if (e.pointerType !== 'mouse' || held) return
      vx += e.offsetX < knob.offsetWidth / 2 ? 130 : -130
      goes()
    },
    on,
  )
  addEventListener('resize', goes, on)
  draw()
  vx = 70
  goes()
  return {
    tug() {
      if (dragged) {
        dragged = false
        return
      }
      if (still()) return switches()
      tugged = true
      vy += 720
      vx += 40
      goes()
    },
    stop() {
      all.abort()
      cancelAnimationFrame(asked)
    },
  }
}
