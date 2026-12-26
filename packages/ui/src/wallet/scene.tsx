/** A page in two parts: what they have, on a field of colour, and the work, in a sheet below it. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { NETWORKS } from '@stillmine/core/config'
import { locale } from '@stillmine/core/say'
import { type CSSProperties, type ReactNode, useLayoutEffect, useState } from 'react'
import { AlertCircle, ArrowLeft, Check, type Icon, Key, Lock, ShieldTick } from '../icons.tsx'
import { useMoney, useNetwork } from './bindings.tsx'
import { Title, useReadTo } from './frame.tsx'

interface Said {
  of: string
  is: ReactNode
}
/**
 * What changes in one place crosses over: the old fades as the new appears, and the place keeps its size. `of` is what it
 * says, so words that didn't change stay perfectly still.
 */
export function Cross({ of, children }: { of: string; children: ReactNode }) {
  const [now, setNow] = useState<Said & { was?: Said }>({ of, is: children })
  if (now.of !== of) setNow({ of, is: children, was: { of: now.of, is: now.is } })
  const { was } = now
  return (
    <div className="sc-cross">
      {was && was.of !== of && (
        <div
          key={was.of}
          className="sc-goes"
          aria-hidden="true"
          inert
          onAnimationEnd={() => setNow({ of, is: children })}
        >
          {was.is}
        </div>
      )}
      <div key={of} className={was && 'sc-comes'}>
        {children}
      </div>
    </div>
  )
}

const STATES = {
  safe: {
    Icon: ShieldTick,
    get words() {
      return t`Quantum-safe`
    },
  },
  'not-yet': {
    Icon: Key,
    get words() {
      return t`Not quantum-safe yet`
    },
  },
  /** For another site, for a few minutes: an ordinary key signs for it, as in any other wallet. */
  open: {
    Icon: Key,
    get words() {
      return t`Not quantum-safe right now`
    },
  },
  locked: {
    Icon: Lock,
    get words() {
      return t`Locked`
    },
  },
}

/** More signs than this don't fit on a phone at full size. */
const LONG = 7.6
/** The biggest thing on its page. `usd` is left out while the wallet is locked: it's there, but it isn't shown. */
export function Money({ usd }: { usd?: number }) {
  const { money, parts } = useMoney()
  const { value, format } = parts(usd ?? 0)
  const all = new Intl.NumberFormat(locale(), format as Intl.NumberFormatOptions).formatToParts(value)
  const hidden = usd === undefined
  const symbol = <span>{all.find((p) => p.type === 'currency')?.value}</span>
  const after = all.at(-1)?.type === 'currency'
  const small = /^(decimal|fraction)$/
  const signs = all.reduce(
    (n, p) => n + p.value.length * (small.test(p.type) || p.value === ',' ? 0.46 : 1),
    0,
  )
  return (
    // A fortune gets smaller, because it never wraps and never moves.
    <p className="sc-money" style={signs > LONG ? ({ '--signs': signs } as CSSProperties) : undefined}>
      <span className="sr-only">{hidden ? t`Hidden until you unlock` : money(usd)}</span>
      {/* The whole amount is big and what follows its point is small, on whichever side a language puts the currency. */}
      <span dir="ltr" aria-hidden="true">
        {!after && symbol}
        {hidden ? (
          <b>••••</b>
        ) : (
          all
            .filter((p) => !['currency', 'literal'].includes(p.type))
            .map((p) => (small.test(p.type) ? <i key={p.type}>{p.value}</i> : p.value))
        )}
        {after && (
          <i>
            {'\u00a0'}
            {all.at(-1)?.value}
          </i>
        )}
      </span>
    </p>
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

/** Letters that still fit on two lines as big as money. */
const LONG_NAME = 20

/** The page before this one had the light on. */
let lit = false

/**
 * `state` is said in words under what they have, so nobody has to see the colour. Only `safe` turns the light on, and
 * only a page that has just read it from Stellar may say so.
 */
export function Scene({
  state,
  held,
  above,
  title,
  says,
  step,
  onBack,
  top,
  chip,
  acts,
  children,
}: {
  state?: keyof typeof STATES
  /** What stands on the field. A wallet that isn't made yet has nothing in it, and says so. */
  held?: ReactNode
  /** Small, over it: whose it is. */
  above?: string
  /** Said on the field itself, as big as money, when there's no wallet to show at all. */
  title?: string
  /** In place of the state's own words. Empty keeps its room, so nothing moves when there's something to say. */
  says?: string
  /** Which part of a way this is. A new one starts at the top of the sheet, however far the last was read. */
  step?: string
  onBack?: () => void
  /** The field's first line, in place of our name. */
  top?: ReactNode
  /** In place of the state's own words, when they can be pressed. */
  chip?: ReactNode
  /** The round buttons under them. */
  acts?: ReactNode
  children: ReactNode
}) {
  const page = useReadTo(step)
  // From one lit page to the next it's simply on. It comes on once, when Stellar says so.
  const [already, setAlready] = useState(lit)
  useLayoutEffect(() => {
    lit = state === 'safe'
    if (!lit) setAlready(false)
  }, [state])
  const test = NETWORKS[useNetwork()].friendbot
  const said = state && STATES[state]
  return (
    <main
      ref={page}
      className="sc"
      data-lit={state === 'safe' ? 'on' : 'off'}
      data-already={already || undefined}
    >
      <div className="sc-field">
        <span className="sc-light" aria-hidden="true" />
        <header className="sc-top">
          {top ?? (
            <>
              {onBack ? (
                <button type="button" onClick={onBack} aria-label={t`Back`} className="sc-back">
                  <ArrowLeft size={24} />
                </button>
              ) : (
                <span className="sc-name">Stillmine</span>
              )}
              {test && (
                <span>
                  <Trans>Test money</Trans>
                </span>
              )}
            </>
          )}
        </header>
        <div className="sc-held">
          {above !== undefined && <span className="sc-above">{above}</span>}
          {title ? (
            <Title className="sc-hello" long={title.length > LONG_NAME}>
              {title}
            </Title>
          ) : (
            held || <Money usd={state === 'locked' ? undefined : 0} />
          )}
          {chip ??
            (says !== undefined ? (
              <span className="sc-chip">{says}</span>
            ) : (
              said && (
                <span className="sc-chip">
                  <said.Icon size={18} />
                  {said.words}
                </span>
              )
            ))}
        </div>
        {acts && <div className="sc-acts">{acts}</div>}
      </div>
      <div className="sc-sheet">
        <div key={step} className="sc-work">
          {children}
        </div>
      </div>
    </main>
  )
}

/** While a page's own code comes. The light stays as the last page had it, and nothing is said about it. */
export const Opening = ({ onBack }: { onBack?: () => void }) => (
  <main className="sc sc-opening" data-lit={lit ? 'on' : 'off'} data-already={lit || undefined} aria-busy>
    <div className="sc-field">
      <span className="sc-light" aria-hidden="true" />
      <header className="sc-top">
        {onBack ? (
          <button type="button" onClick={onBack} aria-label={t`Back`} className="sc-back">
            <ArrowLeft size={24} />
          </button>
        ) : (
          <span className="sc-name">Stillmine</span>
        )}
      </header>
      <div className="sc-held">
        <span className="ghost sc-waits" />
      </div>
    </div>
    <div className="sc-sheet" />
  </main>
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
