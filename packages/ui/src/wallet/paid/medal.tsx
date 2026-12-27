/**
 * Their portrait with their code printed round it. It grows out of the face, only the dots that change move while they
 * type, and once somebody pays it folds back into the middle and the one who paid comes out.
 */
import { type ReactNode, useEffect, useLayoutEffect, useRef } from 'react'
import { Face } from '../face.tsx'
import { rings } from '../send/portrait.tsx'
import { type Dot, drawSeal, sealOf } from './seal.ts'

/** Milliseconds between the dot nearest to the face and the last one, and for each of them. */
const [SPREAD, EACH] = [400, 320]
/** One that's only another digit, and one on its way out. */
const [SMALL, OUT] = [220, 180]
/** Sharp enough for the largest one on the sharpest screen. */
const SIZE = 960

/** Leaves at rest and eases in, without going past its place. */
const settle = (t: number) => (1 - (1 + 7 * t) * Math.exp(-7 * t)) / (1 - 8 * Math.exp(-7))

interface Moving {
  dot: Dot
  from: number
  to: number
  /** When it starts, and how long it takes. */
  at: number
  ms: number
}
const much = ({ from, to, at, ms }: Moving, now: number) =>
  from + (to - from) * settle(Math.min(1, Math.max(0, (now - at) / ms)))

/** `text`: nothing, and there's no code. */
function useSeal(text: string | undefined) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const all = useRef(new Map<string, Moving>())
  useLayoutEffect(() => {
    const el = canvas.current
    const c = el?.getContext('2d')
    if (!el || !c) return
    const next = text ? sealOf(text) : new Map<string, Dot>()
    const now = performance.now()
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const was = all.current
    // Another size of code has none of the same dots, and neither has the first one.
    const fresh = ![...next.keys()].some((k) => was.has(k))
    for (const [key, m] of was) {
      if (next.has(key) || !m.to) continue
      const wait = text ? 0 : (1 - m.dot.far) * OUT
      was.set(key, { ...m, from: much(m, now), to: 0, at: now + wait, ms: OUT })
    }
    for (const [key, dot] of next) {
      const m = was.get(key)
      if (m?.to) continue
      const from = m ? much(m, now) : 0
      was.set(key, { dot, from, to: 1, at: fresh ? now + dot.far * SPREAD : now, ms: fresh ? EACH : SMALL })
    }
    const { color } = getComputedStyle(el)
    let frame = 0
    const draw = (t: number) => {
      // The clock of a frame can stand a little before the moment this was asked.
      const at = still ? Number.POSITIVE_INFINITY : Math.max(t, now)
      c.clearRect(0, 0, SIZE, SIZE)
      let going = false
      const seen: [Dot, number][] = []
      for (const [key, m] of was) {
        const k = still ? m.to : much(m, at)
        if (at < m.at + m.ms) going = true
        else if (!m.to) was.delete(key)
        if (k > 0) seen.push([m.dot, k])
      }
      drawSeal(c, seen, SIZE, color)
      if (going) frame = requestAnimationFrame(draw)
    }
    draw(now)
    return () => cancelAnimationFrame(frame)
  }, [text])
  return canvas
}

export function Medal({
  of,
  name,
  text,
  says,
  is,
  by,
  children,
}: {
  /** Whose it is. */
  of: string
  name?: string | undefined
  /** What the code holds. */
  text: string
  /** What it is, for whoever can't see it. */
  says: string
  /** `small`: beside a number they're typing. `paid`: whoever paid is in it. */
  is: 'code' | 'small' | 'asks' | 'paid'
  /** Who paid. */
  by?: { of: string; name?: string | undefined } | undefined
  /** What stands in it when nobody knows who paid. */
  children?: ReactNode
}) {
  const paid = is === 'paid'
  const canvas = useSeal(paid ? undefined : text)
  const box = useRef<HTMLDivElement>(null)
  // Its size moves only once it's there: a drawer that has just opened shows it as it is.
  useEffect(() => {
    const id = setTimeout(() => box.current?.setAttribute('data-moves', ''), 60)
    return () => clearTimeout(id)
  }, [])
  return (
    <div ref={box} className="md" data-is={is}>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <path d={rings((paid && by?.of) || of, 89, 5)} />
      </svg>
      <span className="md-paper">
        <canvas ref={canvas} width={SIZE} height={SIZE} role="img" aria-label={says} aria-hidden={paid} />
        <Face {...{ of, name }} size={52} />
      </span>
      {paid && <span className="md-by">{by ? <Face of={by.of} name={by.name} size={132} /> : children}</span>}
    </div>
  )
}
