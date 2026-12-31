/** What every tray of a trade has: its first line, and at its end the slide or what helps instead. */
import { t } from '@lingui/core/macro'
import type { TradeCoin } from '@stillmine/core/config'
import type { Reason } from '@stillmine/core/flow'
import { thingIdOf } from '@stillmine/core/trade/check'
import { ON_ITS_WAY } from '@stillmine/core/words'
import type { ReactNode } from 'react'
import { useLocation } from 'wouter'
import { useOnline } from '../../data.tsx'
import { Close } from '../../icons/bold-more.tsx'
import { Button } from '../../parts.tsx'
import { End, useFirst } from '../market/after.tsx'
import { whySwap } from '../swap/says.ts'
import { Slide } from '../swap/slide.tsx'
import { ThingLogo } from '../thing.tsx'
import type { TradeNow } from './trade-now.ts'

/** How far the ring is when nothing has been sent. */
const ASKS = 0.03

export function Top({
  title,
  busy,
  onClose,
  children,
}: {
  title?: string
  busy: boolean
  onClose?: (() => void) | undefined
  children?: ReactNode
}) {
  return (
    <div className="or-top">
      {title && <h3>{title}</h3>}
      {children}
      {onClose && (
        <button
          type="button"
          className="or-shut"
          aria-label={t`Close this`}
          disabled={busy}
          onClick={onClose}
        >
          <Close size={20} />
        </button>
      )}
    </div>
  )
}

/** Their wallet's first dollars need a place there. That's a change to the address, and it takes a while. */
export function Adding({ on, title }: { on: TradeCoin; title: string }) {
  const online = useOnline()
  useFirst()
  return (
    <End
      logo={<ThingLogo of={{ id: thingIdOf(on), code: on }} plain />}
      done={ASKS}
      title={title}
      says={t`Making a place for USDC in your wallet. About 30 seconds, so keep this page open.`}
    >
      {!online && <p className="or-step">{ON_ITS_WAY.offline.title}</p>}
    </End>
  )
}

/** Letters there's room for beside the slide's knob on a small phone. */
const FITS = 26
/** `why`: what's missing, in the words of the person it happens to. Stellar's own refusal comes after that. */
export function Yes({
  now,
  why,
  whyOf = whySwap,
  says,
  tone,
  onYes,
}: {
  now: Omit<TradeNow, 'answer' | 'adding'>
  /** Stellar's refusals, in the words of what's being done. */
  whyOf?: (no: Reason) => string
  why?: string | undefined
  says: string
  tone?: 'in' | 'out' | 'ink'
  onYes?: () => void
}) {
  const online = useOnline()
  const [, go] = useLocation()
  const stops = !online
    ? t`No connection`
    : (why ?? (now.no ? whyOf(now.no) : now.away ? t`Stellar didn’t answer` : undefined))
  // What fits stands on the slide itself, and anything longer above it. Never both.
  const fits = !!stops && stops.length <= FITS
  const told = stops && !fits ? stops : now.problem === stops ? undefined : now.problem
  return (
    <>
      {told && (
        <p className="or-wrong" role="alert">
          {told}
        </p>
      )}
      {now.no?.code === 'renew' ? (
        <Button onClick={() => go('/protection')}>{t`Renew it`}</Button>
      ) : now.away && online && !why ? (
        <Button quiet busy={now.retries} onClick={now.again}>{t`Ask Stellar again`}</Button>
      ) : (
        <Slide
          says={now.busy ? t`Waiting for your passkey` : fits ? stops : says}
          busy={now.busy}
          asks
          off={!!stops || !now.may}
          why={fits}
          {...(tone && { tone })}
          onYes={() => {
            onYes?.()
            void now.press()
          }}
        />
      )}
    </>
  )
}
