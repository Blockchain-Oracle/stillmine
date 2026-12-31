/** What the review and the way there share: the crossing, both amounts under it, and small lines of facts. */
import { ltr } from '@stillmine/core/say'
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { Tick } from '../../icons/bold-more.tsx'
import { Face } from '../face.tsx'
import { codeOf, exact } from '../pieces.tsx'
import { Soon, Wrong } from '../pieces-more.tsx'
import { Crossing, type Ends, type Goes } from './crossing.tsx'
import { Coin } from './note.tsx'
import { ends, nameOf, type Side, type Sides } from './sides.ts'

export const many = (units: bigint | string, coin: string) => ltr(`${exact(units)}\u00a0${codeOf(coin)}`)

const coins = ({ give, get }: Sides): Ends => ({
  from: <Coin of={give} size={52} />,
  to: <Coin of={get} size={52} />,
  goes: (done) => <Coin of={{ ...(done > 0.5 ? get : give), at: 'stellar' }} size={30} />,
  at: [give.at, get.at],
})
/** It starts where the page before it left the coin, and moves from there. */
export function Moving({ of, done, state }: { of: Sides | Ends; done: number; state: Goes }) {
  const box = useRef<HTMLDivElement>(null)
  const [now, setNow] = useState(0)
  useLayoutEffect(() => {
    // Read once, so the browser has drawn the start and there's something to move from.
    box.current?.getBoundingClientRect()
    setNow(done)
  }, [done])
  return (
    <div ref={box}>
      <Crossing of={'give' in of ? coins(of) : of} done={now} state={state} />
    </div>
  )
}

const Half = ({ side, units, waits }: { side: Side; units?: bigint; waits?: string }) => (
  <span>
    <b>
      {units !== undefined ? (
        // Too long for one line, the coin goes to the next one whole.
        many(units, side.coin).replace('\u00a0', ' ')
      ) : waits ? (
        <Soon label={waits} />
      ) : (
        '—'
      )}
    </b>
    {nameOf(side.at)}
  </span>
)
export const Two = ({
  of,
  gives,
  gets,
  waits,
}: {
  of: Sides
  gives: bigint
  gets?: bigint
  /** What's being asked, while the second one isn't known. */
  waits?: string
}) => (
  <p className="ck-two">
    <Half side={of.give} units={gives} />
    <Half side={of.get} units={gets} waits={waits} />
  </p>
)

export const Lines = ({ children }: { children: ReactNode }) => <dl className="ck-lines">{children}</dl>
export const Line = ({ name, children }: { name: string; children: ReactNode }) => (
  <div>
    <dt>{name}</dt>
    <dd>{children}</dd>
  </div>
)

/** What can be pressed, and what went wrong with it. However long the rest is, this part is always in sight. */
export const Foot = ({ wrong, children }: { wrong?: ReactNode; children: ReactNode }) => (
  <footer className="ck-foot">
    <Wrong>{wrong}</Wrong>
    {children}
  </footer>
)

/** The two ends are what people compare, so those stand out. */
export const Address = ({ of, size = 28 }: { of: string; size?: number }) => {
  const [head = '', tail = ''] = ends(of).split('…')
  return (
    <span className="ad" title={of} dir="ltr">
      <Face of={of} size={size} />
      <span>
        <b>{head}</b>
        <i>…</i>
        <b>{tail}</b>
      </span>
    </span>
  )
}

/** What really happens, one after the other. */
export const Way = ({ steps, done, waits }: { steps: string[]; done: number; waits?: boolean }) => (
  <ol className="go">
    {steps.map((s, i) => (
      <li key={s} data-done={i < done || undefined} data-now={(i === done && !waits) || undefined}>
        <i>
          <Tick size={12} />
        </i>
        <span>{s}</span>
      </li>
    ))}
  </ol>
)
