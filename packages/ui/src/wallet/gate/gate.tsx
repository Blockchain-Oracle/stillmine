/**
 * The page before a wallet is open. One picture, a few words, and what to press, always in the same place: under each
 * other on a phone, side by side on a computer.
 */
import { t } from '@lingui/core/macro'
import { NETWORKS } from '@stillmine/core/config'
import type { FormEvent, ReactNode, Ref } from 'react'
import { ArrowLeft } from '../../icons.tsx'
import { useNetwork } from '../bindings.tsx'
import { Title, useReadTo } from '../frame.tsx'
import '../swap/swap.css'
import './gate.css'

export function Gate({
  art,
  title,
  says,
  step,
  parts,
  onBack,
  side,
  under,
  much,
  end,
  onSubmit,
  children,
  acts,
}: {
  art: ReactNode
  title: string
  /** One sentence. What's in it can change while they read, so it's said out loud too. */
  says?: ReactNode
  /** Which part of a way this is. A new one starts at the top. */
  step?: string
  /** How many parts that way has, and which one this is, from zero. */
  parts?: { of: number; at: number } | undefined
  onBack?: (() => void) | undefined
  /** Across from the way back, in place of the network's name. */
  side?: ReactNode
  /** Right under the picture: whose it is. */
  under?: ReactNode
  /** There's a lot to read, so the picture takes less room. */
  much?: boolean
  /** Where what has to be read ends. */
  end?: Ref<HTMLSpanElement>
  /** Something is typed here, so Enter does what the button does. */
  onSubmit?: (e: FormEvent) => void
  children?: ReactNode
  /** What to press. It stays in sight. */
  acts?: ReactNode
}) {
  const page = useReadTo(step)
  const net = NETWORKS[useNetwork()]
  const Work = onSubmit ? 'form' : 'div'
  return (
    <main ref={page} className="sc gt" data-much={much || undefined}>
      <header className="sc-top gt-top">
        {onBack ? (
          <button type="button" className="sc-back" aria-label={t`Back`} onClick={onBack}>
            <ArrowLeft size={24} />
          </button>
        ) : (
          <span className="sc-name">Stillmine</span>
        )}
        {side ?? (net.friendbot && <span className="gt-net">{net.name}</span>)}
      </header>
      <div className="gt-main">
        <div className="gt-art">
          {art}
          <div className="gt-under">{under}</div>
        </div>
        <Work className="gt-work" {...(onSubmit && { onSubmit, autoComplete: 'off' })}>
          {parts && parts.of > 1 && (
            <div
              className="gt-parts"
              role="progressbar"
              aria-label={t`Step ${parts.at + 1} of ${parts.of}`}
              aria-valuemin={1}
              aria-valuemax={parts.of}
              aria-valuenow={parts.at + 1}
            >
              {Array.from({ length: parts.of }, (_, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: they never change places
                <i key={i} data-is={i < parts.at ? 'done' : i === parts.at ? 'now' : undefined} />
              ))}
            </div>
          )}
          <div key={step} className="gt-step">
            <Title className="gt-title">{title}</Title>
            {says && (
              <p className="gt-say" role="status">
                {says}
              </p>
            )}
            {children}
          </div>
          {end && <span ref={end} />}
          {acts && <div className="gt-go">{acts}</div>}
        </Work>
      </div>
    </main>
  )
}
