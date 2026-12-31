/** Whoever a payment is for, framed like the portrait on a banknote. Without anybody yet, the frame is empty. */
import type { Item } from '@stillmine/core/flow'
import { type CSSProperties, memo, type ReactNode } from 'react'
import { Link } from '../../icons.tsx'
import { Face, weaveOf } from '../face.tsx'
import { Thumb } from '../pieces-more.tsx'
import type { Ends } from '../swap/crossing.tsx'
import { Coin } from '../swap/note.tsx'

const [LINES, STEPS] = [5, 220]
/** Fine rings round it that never meet, waved by the address they're for. `near`: the first one. `deep`: how far it waves. */
export function rings(of: string, near = 82, deep = 13) {
  const { wave, turn } = weaveOf(of)
  const waves = 14 + Math.round((wave - 74) / 6)
  return Array.from({ length: LINES }, (_, n) =>
    Array.from({ length: STEPS + 1 }, (_, i) => {
      const a = (i / STEPS) * Math.PI * 2
      const r = near + n * 1.5 + Math.cos(a * waves + n * turn * 2.4) * (deep - n * 0.6)
      return `${i ? 'L' : 'M'}${(100 + r * Math.cos(a)).toFixed(1)} ${(100 + r * Math.sin(a)).toFixed(1)}`
    }).join(''),
  ).join('')
}

export const Portrait = memo(
  ({
    of,
    name,
    size,
    by,
    children,
  }: {
    /** Nobody: whoever takes it will be in here. */
    of?: string | undefined
    name?: string | undefined
    size: number
    /** Whose lines an empty frame has. */
    by?: string
    /** Something else that stands in the frame. */
    children?: ReactNode
  }) => (
    <span
      className="pt"
      data-empty={(!of && !children) || undefined}
      style={{ '--size': `${size}px` } as CSSProperties}
      aria-hidden="true"
    >
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <path d={rings(of ?? by ?? '')} />
      </svg>
      {children ?? (of ? <Face {...{ of, name, size }} /> : <Link size={size * 0.34} />)}
    </span>
  ),
)

/** From one person to another. Without a second one, it goes to whoever opens the link. */
export const between = (
  from: { of: string; name?: string | undefined },
  to: { of?: string | undefined; name?: string | undefined },
  goes: ReactNode,
): Ends => ({
  from: <Face of={from.of} name={from.name} size={76} />,
  to: to.of ? (
    <Face of={to.of} name={to.name} size={76} />
  ) : (
    <span className="pt-none">
      <Link size={26} />
    </span>
  ),
  goes: () => goes,
})
export const aCoin = (coin: string) => <Coin of={{ coin, at: 'stellar' }} size={30} />
export const anItem = (item: Item) => (
  <span className="pt-item">
    <Thumb item={item} />
  </span>
)
