/** From one coin to the other. It's Home's own line, and the coin on it is as far as the money really is. */
import type { CSSProperties } from 'react'
import { Tick } from '../../icons/bold-more.tsx'
import { Coin } from './note.tsx'
import type { Sides } from './sides.ts'

const [W, H] = [300, 64]
/** It goes up on the way and isn't straight. `swap.css` says the same for the coin, so that's always on it. */
const at = (n: number) =>
  H / 2 + Math.sin(n * Math.PI * 3.1) * 7 * Math.sin(n * Math.PI) - Math.sin(n * Math.PI) * 14
const LINE = Array.from(
  { length: 61 },
  (_, i) => `${i ? 'L' : 'M'}${((i / 60) * W).toFixed(1)} ${at(i / 60).toFixed(1)}`,
).join('')
const SHADES = [1, 2, 3, 4]

export type Goes = 'ready' | 'moving' | 'stopped' | 'done'
export const Crossing = ({
  of: { give, get },
  done,
  state,
}: {
  of: Sides
  /** From 0 to 1. */
  done: number
  state: Goes
}) => (
  <div className="cr" data-state={state} style={{ '--t': done } as CSSProperties} aria-hidden="true">
    <span className="cr-end" data-place={give.at}>
      <Coin of={give} size={52} />
    </span>
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
      {SHADES.map((n) => (
        <path
          key={n}
          className="cr-shade"
          d={LINE}
          transform={`translate(0 ${n * 4}) scale(1 ${1 - n * 0.14})`}
        />
      ))}
      <path className="cr-all" d={LINE} />
      <path className="cr-gone" d={LINE} pathLength={1} />
    </svg>
    <span className="cr-coin">
      <Coin of={{ ...(done > 0.5 ? get : give), at: 'stellar' }} size={30} />
    </span>
    <span className="cr-end" data-place={get.at} data-landed={state === 'done' || undefined}>
      <Coin of={get} size={52} />
      <i>
        <Tick size={14} />
      </i>
    </span>
  </div>
)
