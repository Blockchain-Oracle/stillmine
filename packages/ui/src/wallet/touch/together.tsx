/**
 * The button's own picture of what it does: two phones come together, and waves go out from where they touch. It shows
 * that three times and then rests. Drawn as lines frame by frame, so a page and a phone show the same.
 */
import { t } from '@lingui/core/macro'
import { useEffect, useRef } from 'react'
import { useAroundWallet } from '../bindings.tsx'
import './together.css'

/** Milliseconds: one time, and how often. */
const [ONE, TIMES] = [2_300, 3]
/** Half as wide and as long as one phone is, how round, and how far apart they start. */
const [W, L, R, APART] = [5.4, 9.6, 2.6, 7.5]
const TURN = (50 * Math.PI) / 180
const inside = (v: number) => Math.min(1, Math.max(0, v))
const soft = (v: number) => v * v * (3 - 2 * v)

/** From a place along the line between the two, and beside it, to the picture. */
const put = (along: number, beside: number) =>
  `${(24 + along * Math.sin(TURN) + beside * Math.cos(TURN)).toFixed(2)} ${(24 - along * Math.cos(TURN) + beside * Math.sin(TURN)).toFixed(2)}`
/** `way`: 1 for theirs. `gap`: between the middle and its top. */
function phone(way: 1 | -1, gap: number) {
  const [near, far] = [way * gap, way * (gap + 2 * L)]
  const r = way * R
  return `M${put(near, -W + R)}L${put(near, W - R)}Q${put(near, W)} ${put(near + r, W)}L${put(far - r, W)}Q${put(far, W)} ${put(far, W - R)}L${put(far, -W + R)}Q${put(far, -W)} ${put(far - r, -W)}L${put(near + r, -W)}Q${put(near, -W)} ${put(near, -W + R)}Z`
}
/** On both sides of where they touch, wider and wider. */
const waves = (r: number) =>
  [1, -1]
    .map(
      (side) =>
        `M${Array.from({ length: 9 }, (_, i) => {
          const a = ((i - 4) / 4) * 0.62
          return put(r * Math.sin(a), side * (W + 0.4 + r * Math.cos(a)))
        }).join('L')}`,
    )
    .join('')

export function Together({ size = 48 }: { size?: number }) {
  const mine = useRef<SVGPathElement>(null)
  const theirs = useRef<SVGPathElement>(null)
  const near = useRef<SVGPathElement>(null)
  const wide = useRef<SVGPathElement>(null)
  useEffect(() => {
    const draw = (joined: number, out: number) => {
      const gap = 0.9 + APART * (1 - joined)
      mine.current?.setAttribute('d', phone(-1, gap))
      theirs.current?.setAttribute('d', phone(1, gap))
      const rings = [near, wide].map((el, i) => [el, inside(out * 1.5 - i * 0.5)] as const)
      for (const [el, its] of rings) {
        el.current?.setAttribute('d', its ? waves(el === near ? 3 : 6.6) : '')
        el.current?.setAttribute('stroke-opacity', its.toFixed(2))
      }
    }
    draw(1, 1)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let [frame, began] = [0, 0]
    const step = (now: number) => {
      began ||= now
      const turn = (now - began) / ONE
      // It ends as it began to mean something: together.
      if (turn >= TIMES - 0.3) return draw(1, 1)
      const at = turn % 1
      const joined = at < 0.7 ? soft(inside((at - 0.08) / 0.26)) : 1 - soft((at - 0.7) / 0.3)
      draw(joined, at < 0.7 ? inside((at - 0.32) / 0.2) : 1 - inside((at - 0.7) / 0.12))
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [])
  return (
    <svg className="tg" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path ref={theirs} />
      <path ref={mine} className="tg-mine" />
      <path ref={near} className="tg-wave" />
      <path ref={wide} className="tg-wave" />
    </svg>
  )
}

/** The button that opens the hands. What it's called says what to do, and the line under it what that is. */
export function TogetherButton({ onPress }: { onPress: () => void }) {
  const { touch } = useAroundWallet()
  const can = touch?.can()
  if (!can) return null
  return (
    <button type="button" className="tg-button" onClick={onPress}>
      <Together />
      <span>
        <b>{t`Hold phones together`}</b>
        <small>{t`Tap to pay`}</small>
      </span>
      {can.nfc && <i>NFC</i>}
    </button>
  )
}
