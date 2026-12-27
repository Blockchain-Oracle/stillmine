/** Parts of a page that only draw what they're given. They know of no wallet, so our front page shows the same ones. */
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react'
import { AlertCircle, Check, type Icon } from '../icons/few.tsx'

interface Said {
  of: string
  is: ReactNode
}
/**
 * What changes in one place crosses over: the old fades as the new appears, and the place keeps its size. `of` is what it
 * says, so words that didn't change stay perfectly still.
 */
export function Cross({ of, children }: { of: string; children: ReactNode }) {
  const [now, setNow] = useState<{ of: string; was?: Said }>({ of })
  // It goes as it was last seen, and not as it once came: what it said can have changed since.
  const last = useRef(children)
  if (now.of !== of) setNow({ of, was: { of: now.of, is: last.current } })
  useEffect(() => {
    last.current = children
  })
  const { was } = now
  return (
    <div className="sc-cross">
      {was && was.of !== of && (
        <div key={was.of} className="sc-goes" aria-hidden="true" inert onAnimationEnd={() => setNow({ of })}>
          {was.is}
        </div>
      )}
      <div key={of} className={was && 'sc-comes'}>
        {children}
      </div>
    </div>
  )
}

/** An amount of one coin, as big as money. A long one gets smaller, because no part of it may be left out. */
export const Coins = ({ amount, code }: { amount: string; code: string }) => (
  <p className="sc-money" style={{ '--signs': amount.length + (code.length + 1) * 0.5 } as CSSProperties}>
    <span dir="ltr">
      {amount}
      <i>{` ${code}`}</i>
    </span>
  </p>
)

/** One of the round buttons on the field. At most three, and only the first job there is stands out. */
export const Act = ({
  Icon,
  main,
  disabled,
  onPress,
  children,
}: {
  Icon: Icon
  main?: boolean
  disabled?: boolean
  onPress: () => void
  children: string
}) => (
  <button type="button" data-main={main || undefined} disabled={disabled} onClick={onPress}>
    <span>
      <Icon size={26} />
    </span>
    {children}
  </button>
)

export interface Step {
  /** What is done, never that it's done: "Make your address". */
  name: string
  /** How long it normally takes. */
  ms: number
}
/** `done` is how many are really over. The next one is happening, unless it `stopped` or there's nothing to reach. */
export const Steps = ({
  steps,
  done,
  stopped,
  waits,
}: {
  steps: Step[]
  done: number
  stopped?: boolean
  waits?: boolean
}) => (
  <ol className="sc-steps">
    {steps.map(({ name, ms }, i) => {
      const is = i < done ? 'done' : i > done || waits ? 'later' : stopped ? 'stopped' : 'now'
      return (
        <li
          key={name}
          data-is={is}
          aria-current={is === 'now' ? 'step' : undefined}
          style={{ '--took': `${ms}ms` } as CSSProperties}
        >
          <span className="sc-ring" aria-hidden="true">
            <svg viewBox="0 0 28 28" aria-hidden="true">
              <circle cx="14" cy="14" r="12" />
              <circle cx="14" cy="14" r="12" pathLength="100" />
            </svg>
            <span>{is === 'stopped' ? <AlertCircle size={26} /> : <Check size={16} />}</span>
          </span>
          {name}
        </li>
      )
    })}
  </ol>
)
