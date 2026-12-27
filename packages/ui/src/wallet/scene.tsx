/** A page in two parts: what they have, on a field of colour, and the work, in a sheet below it. */

import { t } from '@lingui/core/macro'
import { NETWORKS } from '@stillmine/core/config'
import { locale } from '@stillmine/core/say'
import { type CSSProperties, type ReactNode, useLayoutEffect, useState } from 'react'
import { ArrowLeft, Key, Lock, ShieldTick } from '../icons.tsx'
import { useMoney, useNetwork } from './bindings.tsx'
import { Title, useReadTo, useWide } from './frame.tsx'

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
/** The biggest thing on its page. `usd` is left out while it's there, but not shown: the wallet is locked, or the eye is closed. */
export function Money({ usd, says }: { usd?: number | undefined; says?: string }) {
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
      <span className="sr-only">{hidden ? (says ?? t`Hidden until you unlock`) : money(usd)}</span>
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

/** Letters that still fit on two lines as big as money. */
const LONG_NAME = 20

/** The page before this one had its colour. */
let lit = false
/** The next page opens its colour again, because it's another wallet's. */
export const goesDark = () => {
  lit = false
}
/** From one coloured page to the next it's simply there. It opens once, when Stellar says so. */
export function useStays(safe: boolean): boolean {
  const [already, setAlready] = useState(lit)
  useLayoutEffect(() => {
    lit = safe
    if (!lit) setAlready(false)
  }, [safe])
  return already
}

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
  side,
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
  /** Across from the way back, in place of the network's name. */
  side?: ReactNode
  /** The field's first line, in place of our name. */
  top?: ReactNode
  /** In place of the state's own words, when they can be pressed. */
  chip?: ReactNode
  /** The round buttons under them. */
  acts?: ReactNode
  children: ReactNode
}) {
  const page = useReadTo(step)
  const already = useStays(state === 'safe')
  const net = NETWORKS[useNetwork()]
  // On a phone's tab the line under the wallet's name says how it stands. Nobody has to read that twice.
  const wide = useWide()
  const own = !!top && !wide
  const said = own ? undefined : state && STATES[state]
  const label = [top && net.friendbot && net.name, above].filter(Boolean).join(' · ')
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
              {side ?? (net.friendbot && <span>{net.name}</span>)}
            </>
          )}
        </header>
        <div className="sc-held">
          {(above !== undefined || label) && <span className="sc-above">{label}</span>}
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
