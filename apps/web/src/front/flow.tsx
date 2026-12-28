/**
 * The wallet's own line. What goes in stands at one end, what comes out at the other, and the wallet is in the middle.
 * It's drawn again for each thing the wallet does.
 */
import { Face, Round } from './round.tsx'
import type { End } from './verbs.ts'

const [W, H, N] = [1000, 120, 160]
/** `turn`: how far this copy is turned from the first one. */
const wave = (waves: number) => (turn: number) =>
  Array.from({ length: N + 1 }, (_, i) => {
    const x = i / N
    // They leave one end together, run apart, and come together again at the other.
    const apart = Math.min(1, Math.min(x, 1 - x) * 7)
    const y = H / 2 + Math.sin(x * Math.PI * waves + turn) * 46 * apart * apart * (3 - 2 * apart)
    return `${i ? 'L' : 'M'}${(x * W).toFixed(1)} ${y.toFixed(1)}`
  }).join('')
const TURNS = [0, 0.45, 0.9, 1.35, 1.8, 2.25]
const [WIDE, NARROW] = [TURNS.map(wave(9)), TURNS.map(wave(3))]

const Stands = ({ of }: { of: End }) => (
  <span className="fl-end">
    {'who' in of ? <Face of={of.who} /> : <Round logo={of.logo} on={of.on} />}
    <b>{of.name}</b>
  </span>
)

export const Flow = ({ ends: [from, to], name }: { ends: readonly [End, End]; name: string }) => (
  <div className="fl" aria-hidden="true">
    <div className="fl-now" key={name}>
      <Stands of={from} />
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        {(matchMedia('(max-width: 899px)').matches ? NARROW : WIDE).map((d) => (
          <path key={d} d={d} pathLength={1} />
        ))}
      </svg>
      <Stands of={to} />
    </div>
  </div>
)
