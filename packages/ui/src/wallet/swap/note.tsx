/**
 * One side of the card, printed like a banknote. Its colour says where the money is: the wallet's own for this one, and
 * another network's for that one. Its fine lines are drawn as on Home, with a weave of its own for every place.
 */
import { type CSSProperties, memo, type ReactNode } from 'react'
import { Caret } from '../../icons/bold.tsx'
import stellar from '../../logos/networks/stellar.svg'
import { MARKS } from '../across/marks.tsx'
import { useMaker } from '../bindings.tsx'
import { weaveOf } from '../face.tsx'
import { codeOf, Logo } from '../pieces.tsx'
import { useCoinName } from './coins-there.ts'
import { nameOf, type Place, type Side } from './sides.ts'

const [WIDE, HIGH, LINES, STEP] = [520, 170, 16, 6.5]
const linesOf = (of: string) => {
  const { wave, turn } = weaveOf(of)
  return Array.from({ length: LINES }, (_, n) =>
    Array.from({ length: WIDE / STEP + 1 }, (_, i) => {
      const x = i * STEP
      const y =
        92 + Math.sin(x / wave + n * turn) * (30 - n * 0.9) + Math.sin(x / (wave * 0.41) + n * 0.12) * 6
      return `${i ? 'L' : 'M'}${x} ${(y + n * 3).toFixed(1)}`
    }).join(''),
  ).join('')
}
const Weave = memo(({ of }: { of: string }) => (
  <svg className="sw-weave" viewBox={`0 0 ${WIDE} ${HIGH}`} preserveAspectRatio="none" aria-hidden="true">
    <path d={linesOf(of)} />
  </svg>
))

export const Note = ({ place, owner, children }: { place: Place; owner: string; children: ReactNode }) => (
  <section className="sw-note" data-place={place}>
    <Weave of={place === 'stellar' ? owner : place} />
    {children}
  </section>
)

export const Mark = ({ at }: { at: Place }) => (
  <img
    className="sw-net"
    data-stellar={at === 'stellar' || undefined}
    src={at === 'stellar' ? stellar : MARKS[at]}
    alt=""
  />
)
/** A coin, and in its corner the network it's on when that isn't ours. */
export const Coin = ({ of, size }: { of: Side; size: number }) => (
  <span className="sw-coin" style={{ '--size': `${size}px` } as CSSProperties} aria-hidden="true">
    <Logo id={of.coin} code={codeOf(of.coin)} />
    {of.at !== 'stellar' && (
      <i>
        <Mark at={of.at} />
      </i>
    )}
  </span>
)
/** Which coin it is, and a press away from another one. Whoever made it is said when it isn't a known one. */
export function CoinButton({ of, label, onClick }: { of: Side; label: string; onClick: () => void }) {
  const maker = useMaker()
  const named = useCoinName()
  const code = codeOf(of.coin)
  const [, issuer] = of.coin.split(':')
  const known = of.at !== 'stellar' || !issuer || named(of.coin) !== undefined
  const under = known ? nameOf(of.at) : maker({ id: of.coin, issuer })
  return (
    <button type="button" className="sw-pick" aria-label={label} aria-haspopup="dialog" onClick={onClick}>
      <Coin of={of} size={36} />
      <span>
        <b>{code}</b>
        <small>{under}</small>
      </span>
      <Caret size={14} />
    </button>
  )
}

/** It gets smaller before its last digit is cut. `cqw` is a hundredth of the room it has. */
export const fit = (signs: number): CSSProperties => ({
  fontSize: `clamp(20px, ${(100 / (Math.max(signs, 1) * 0.58)).toFixed(1)}cqw, var(--most))`,
})
