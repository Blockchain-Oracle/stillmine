/** Where the backup words go: a sheet on its way into an envelope, and then sealed with the wallet's own face. */
import { useEffect, useRef } from 'react'
import { Face } from '../face.tsx'
import { frame, ring } from '../round.ts'
import './paper.css'

/** Numbers and words, as far away as a drawing is. */
const LINES = [46, 52, 38, 58, 44, 50, 54, 40, 48, 56, 42, 46]
  .map((long, i) => `M${i % 2 ? 124 : 30} ${40 + Math.floor(i / 2) * 22}h6m10 0h${long}`)
  .join('')
const FRAME = frame(232, 190, 11, 2.4, 16)
const SEAL = [0.1, -0.1].map((wave) => ring({ x: 48, y: 48, w: 78, h: 78 }, wave))

/** The opening is this far down. */
const TOP = 104
/** The flap. 1: shut, with its point down. -1: up, behind the sheet. */
const flap = (shut: number) => {
  const [y, turn] = [TOP + 96 * shut, 8 * shut]
  return `M8 ${TOP}L138 ${(y - turn).toFixed(1)}Q150 ${(y + turn).toFixed(1)} 162 ${(y - turn).toFixed(1)}L292 ${TOP}Z`
}

export type Is = 'out' | 'in' | 'sealed'
/** How far the sheet stands out, how far the flap is shut, and whether their face is on it. */
const ENDS: Record<Is, [number, number, number]> = { out: [1, -1, 0], in: [0, -1, 0], sealed: [0, 1, 1] }
/** Milliseconds each of them waits: a flap doesn't shut on a sheet that's still on its way. */
const WAITS: [number, number, number] = [260, 120, 480]
/** How strongly each is pulled, and how soon it's still. Paper doesn't bounce. A seal does, once. */
const PULLS: [number, number][] = [
  [90, 17],
  [210, 26],
  [320, 20],
]

/** `out`: the sheet stands out of it. `in`: it goes inside. `sealed`: it's shut, and their face is on it. */
export function Envelope({ is, owner, name }: { is: Is; owner: string; name: string }) {
  const sheet = useRef<HTMLSpanElement>(null)
  const seal = useRef<HTMLSpanElement>(null)
  const back = useRef<SVGPathElement>(null)
  const front = useRef<SVGPathElement>(null)
  /** Where each of them is. One that's first seen sealed has been for a while. */
  const at = useRef<number[]>(is === 'sealed' ? ENDS.sealed : is === 'in' ? ENDS.out : ENDS.in)
  useEffect(() => {
    const to = ENDS[is]
    const draw = () => {
      const [out = 0, shut = 0, face = 0] = at.current
      sheet.current?.style.setProperty('transform', `translateY(${((1 - out) * 50).toFixed(2)}%)`)
      seal.current?.style.setProperty('transform', `scale(${Math.max(0.001, face).toFixed(3)})`)
      back.current?.setAttribute('d', shut < 0 ? flap(shut) : '')
      front.current?.setAttribute('d', shut < 0 ? '' : flap(shut))
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) at.current = to
    draw()
    if (to.every((x, i) => x === at.current[i])) return
    const speeds = [0, 0, 0]
    const start = performance.now()
    let last = start
    let id = requestAnimationFrame(function step(time) {
      // In small steps, or a slow phone would throw it across the page.
      const many = Math.max(1, Math.min(12, Math.round((time - last) / 8)))
      const by = Math.min(0.012, Math.max(0, time - last) / 1000 / many)
      last = time
      let moves = false
      at.current = at.current.map((x, i) => {
        const [end, [pull, slow]] = [to[i] ?? 0, PULLS[i] ?? [1, 1]]
        if (time - start < (WAITS[i] ?? 0)) {
          moves ||= x !== end
          return x
        }
        let now = x
        for (let n = 0; n < many; n++) {
          speeds[i] = (speeds[i] ?? 0) + (pull * (end - now) - slow * (speeds[i] ?? 0)) * by
          now += speeds[i] * by
        }
        if (Math.abs(end - now) < 0.002 && Math.abs(speeds[i] ?? 0) < 0.02) return end
        moves = true
        return now
      })
      draw()
      if (moves) id = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(id)
  }, [is])
  return (
    <div className="nv" aria-hidden="true">
      <svg className="nv-all" viewBox="0 0 300 300" aria-hidden="true">
        <path ref={back} className="nv-back" />
        <path d={`M8 ${TOP}H292V282H8Z`} className="nv-inside" />
      </svg>
      <span className="nv-room">
        <span ref={sheet} className="nv-sheet">
          <svg viewBox="0 0 232 190" aria-hidden="true">
            {FRAME.map((d, i) => (
              <path key={d.slice(0, 24)} d={d} className="nv-edge" data-second={!!i || undefined} />
            ))}
            <path d={LINES} className="nv-lines" />
          </svg>
        </span>
      </span>
      <svg className="nv-all" viewBox="0 0 300 300" aria-hidden="true">
        <path
          className="nv-front"
          d={`M8 ${TOP}L138 194Q150 202 162 194L292 ${TOP}V280A14 14 0 0 1 278 294H22A14 14 0 0 1 8 280Z`}
        />
        <path className="nv-fold" d="M13 289L116 180M287 289L184 180" />
        <path ref={front} className="nv-flap" />
      </svg>
      <span ref={seal} className="nv-seal">
        <svg viewBox="0 0 96 96" aria-hidden="true">
          {SEAL.map((d, i) => (
            <path key={d.slice(0, 24)} d={d} data-second={!!i || undefined} />
          ))}
        </svg>
        <span>
          <Face of={owner} name={name} size={64} />
        </span>
      </span>
    </div>
  )
}
