/**
 * One address, twice: in lines as it is with its old key, and filled with its colour as it is in Stillmine. The edge
 * between them goes over it once, and then it's theirs to drag. The letters round it are the same on both sides.
 */
import { t } from '@lingui/core/macro'
import { day } from '@stillmine/core/say'
import { inkOf, ring, shapeOf } from '@stillmine/ui/shape'
import { type CSSProperties, type KeyboardEvent, type PointerEvent, useEffect, useState } from 'react'
import { real, useOff } from './real.ts'
import { calm } from './start.tsx'

/** As many lines as this face has everywhere else. */
const COPIES = 7
/** An address has 56 letters. */
const TURNS = Array.from({ length: 56 }, (_, i) => (i * 360) / 56)
/** Where the edge comes to lie, in hundredths of the way across, and how far it can go. */
const [RESTS, LEAST, MOST] = [46, 4, 96]

export function Half({ of }: { of: string }) {
  const off = useOff()
  const [{ at, held }, set] = useState({ at: calm() ? RESTS : 100, held: false })
  useEffect(() => {
    // Its letters are read first, and then the old key goes.
    const id = setTimeout(() => set((s) => (s.held ? s : { at: RESTS, held: false })), 700)
    return () => clearTimeout(id)
  }, [])
  const shape = shapeOf(of)
  const d = [...ring(shape, false, COPIES, true), ...ring(shape, true, COPIES, true)].join('')
  const put = (to: number) => set({ at: Math.min(MOST, Math.max(LEAST, to)), held: true })
  const follow = (e: PointerEvent) => {
    const { left, width } = e.currentTarget.getBoundingClientRect()
    put(((e.clientX - left) / width) * 100)
  }
  const keys = (e: KeyboardEvent) => {
    const to = { ArrowLeft: at - 4, ArrowRight: at + 4, Home: LEAST, End: MOST }[e.key]
    if (to === undefined) return
    e.preventDefault()
    put(to)
  }
  const drawing = (filled: boolean) => (
    <svg viewBox="0 0 200 200" aria-hidden="true" className={filled ? 'hf-full' : 'hf-lines'}>
      <circle cx="100" cy="100" r="74" />
      <path d={d} transform="translate(26 26) scale(1.48)" />
    </svg>
  )
  return (
    <div className="hf-box">
      <div
        className="hf"
        role="slider"
        tabIndex={0}
        aria-label={t`One address, before and in Stillmine`}
        aria-valuemin={LEAST}
        aria-valuemax={MOST}
        aria-valuenow={Math.round(Math.min(MOST, at))}
        data-face={inkOf(of)}
        data-face-here
        data-held={held || undefined}
        style={{ '--edge': `${at}%` } as CSSProperties}
        onKeyDown={keys}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          follow(e)
        }}
        onPointerMove={(e) => e.buttons > 0 && follow(e)}
      >
        {drawing(false)}
        {drawing(true)}
        <svg viewBox="0 0 200 200" aria-hidden="true" className="hf-letters">
          {TURNS.map((turn, i) => (
            <text key={turn} x="100" y="15.4" transform={`rotate(${turn.toFixed(2)} 100 100)`}>
              {of[i]}
            </text>
          ))}
        </svg>
        <span className="hf-edge" aria-hidden="true">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 7l-5 5 5 5M15 7l5 5-5 5" />
          </svg>
        </span>
      </div>
      <div className="hf-says">
        <p>
          <b>{t`An ordinary address`}</b>
          <span>{t`The old key moves its money`}</span>
        </p>
        <p>
          <b>{t`The same one in Stillmine`}</b>
          <span>{off ? t`Old key off since ${day(Date.parse(real.off.at))}` : t`Old key still on`}</span>
        </p>
      </div>
    </div>
  )
}
