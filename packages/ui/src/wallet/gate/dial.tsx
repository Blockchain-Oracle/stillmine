/**
 * Every wallet has a face of its own. Here they're turned by hand, like a dial: each eighth of a turn is another one,
 * and in between, one's lines bend into the next one's. It runs on a little after it's let go, and then it lies still.
 */
import { inks } from '@stillmine/tokens/inks'
import { type PointerEvent, useCallback, useEffect, useRef } from 'react'
import { INKS, shapeOf } from '../shape.ts'
import './figure.css'

/** Degrees from one face to the next. */
const NEXT = 45
const [COPIES, STEPS] = [7, 170]
/** The first one they see, and how many go by before it. */
const [FIRST, BEFORE] = [5, 3]
/** How strongly it's pulled to the nearest face, and how much of its speed that takes. */
const [PULL, DRAG] = [46, 10.4]
/** Milliseconds of its own speed that it runs on when it's let go. */
const RUNS_ON = 260

const mod = (n: number, by: number) => ((n % by) + by) % by
const faces = new Map<number, ReturnType<typeof shapeOf>>()
const face = (n: number) => {
  const is = faces.get(n) ?? shapeOf(`face ${n}`)
  faces.set(n, is)
  return is
}
const colours = (n: number) => inks[INKS[mod(n, INKS.length)] ?? 'teal'].face
const MARKS = Array.from({ length: 56 }, (_, i) => (i * 360) / 56)

/** Both rings, somewhere between two faces. */
function lines(n: number, part: number): string {
  const [one, two] = [face(n), face(n + 1)]
  let d = ''
  for (const [radius, way] of [
    [36, 1],
    [17, -1],
  ] as const)
    for (let c = 0; c < COPIES; c++) {
      const [t1, t2] = [one, two].map((s) => (way * c * s.lean * Math.PI * 2) / COPIES) as [number, number]
      for (let i = 0; i < STEPS; i++) {
        const a = (i / STEPS) * Math.PI * 2
        const wave =
          (1 - part) * one.deep * Math.cos(one.waves * a + t1) +
          part * two.deep * Math.cos(two.waves * a + t2)
        const r = radius * (1 + wave)
        d += `${i ? 'L' : 'M'}${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`
      }
      d += 'Z'
    }
  return d
}

export function Dial() {
  const box = useRef<HTMLSpanElement>(null)
  const path = useRef<SVGPathElement>(null)
  const ring = useRef<SVGGElement>(null)
  /** Where it is in degrees, how fast it turns a second, and where it's going. */
  const is = useRef({ at: FIRST * NEXT, speed: 0, to: FIRST * NEXT, frame: 0, last: 0 })
  const held = useRef<{ angle: number; at: number; when: number; moved: number }>(undefined)

  const draw = useCallback(() => {
    const { at } = is.current
    const n = Math.floor(at / NEXT)
    const part = at / NEXT - n
    // Slow near a face and quick between two, so each is itself for longer.
    const eased = part * part * (3 - 2 * part)
    path.current?.setAttribute('d', lines(n, eased))
    ring.current?.setAttribute('transform', `rotate(${at.toFixed(2)} 100 100)`)
    const [a, b] = [colours(n), colours(n + 1)]
    const mix = (from: string, to: string) =>
      `color-mix(in oklab, ${to} ${(eased * 100).toFixed(1)}%, ${from})`
    box.current?.style.setProperty('--disc', mix(a.disc, b.disc))
    box.current?.style.setProperty('--cut', mix(a.cut, b.cut))
  }, [])
  const run = useCallback(() => {
    const s = is.current
    cancelAnimationFrame(s.frame)
    s.last = performance.now()
    const step = (now: number) => {
      const dt = Math.min(0.032, (now - s.last) / 1000)
      s.last = now
      s.speed += ((s.to - s.at) * PULL - s.speed * DRAG) * dt
      s.at += s.speed * dt
      if (Math.abs(s.to - s.at) < 0.05 && Math.abs(s.speed) < 0.5) {
        s.at = s.to
        s.speed = 0
      } else s.frame = requestAnimationFrame(step)
      draw()
    }
    s.frame = requestAnimationFrame(step)
  }, [draw])
  useEffect(() => {
    const s = is.current
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!still) s.at = (FIRST - BEFORE) * NEXT
    draw()
    if (!still) run()
    return () => cancelAnimationFrame(s.frame)
  }, [draw, run])

  const angle = (e: PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    return (Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180) / Math.PI
  }
  const down = (e: PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    cancelAnimationFrame(is.current.frame)
    held.current = { angle: angle(e), at: is.current.at, when: e.timeStamp, moved: 0 }
  }
  const move = (e: PointerEvent) => {
    const [h, s] = [held.current, is.current]
    if (!h) return
    const now = angle(e)
    // From one side of the full circle to the other is a small step, not a whole turn back.
    const by = mod(now - h.angle + 180, 360) - 180
    const ms = Math.max(1, e.timeStamp - h.when)
    s.speed = s.speed * 0.6 + (by / ms) * 1000 * 0.4
    s.at += by
    held.current = { angle: now, at: h.at, when: e.timeStamp, moved: h.moved + Math.abs(by) }
    draw()
  }
  const up = (e: PointerEvent) => {
    const [h, s] = [held.current, is.current]
    if (!h) return
    held.current = undefined
    // It lay still in their hand before they let go.
    if (e.timeStamp - h.when > 90) s.speed = 0
    // Only pressed: the next one comes.
    s.to =
      h.moved < 3
        ? (Math.round(h.at / NEXT) + 1) * NEXT
        : Math.round((s.at + (s.speed * RUNS_ON) / 1000) / NEXT) * NEXT
    run()
  }
  return (
    <span
      className="fg fg-dial"
      ref={box}
      data-lit
      aria-hidden="true"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <circle className="fg-disc" cx="100" cy="100" r="74" />
        <g className="fg-all" transform="translate(26 26) scale(1.48)">
          <path ref={path} />
        </g>
        <g className="fg-marks" ref={ring}>
          {MARKS.map((turn) => (
            <path key={turn} d="M100 8.5V15" transform={`rotate(${turn.toFixed(2)} 100 100)`} />
          ))}
        </g>
      </svg>
    </span>
  )
}
