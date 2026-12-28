/**
 * The seconds it still takes, counted down. They come from how long each step really takes, and are put right each time
 * one is done. When a step takes longer the count slows down: it never goes back up, and it's never nought before
 * Stellar has all of it.
 */
import { plural, t } from '@lingui/core/macro'
import { useState } from 'react'
import { useNow } from '../bindings.tsx'
import { Digits } from '../digits.tsx'

/** For so much of a step it counts as a clock does. */
const EVEN = 0.75
/** How much of a step is left, after so much of the time it usually takes. */
const rest = (gone: number) =>
  gone < EVEN ? 1 - Math.max(0, gone) : (1 - EVEN) * Math.exp((EVEN - gone) / (1 - EVEN))

export function Left({
  takes,
  at,
  since,
}: {
  /** How long each step usually takes. */
  takes: number[]
  at: number
  /** When the first one began. */
  since?: number | undefined
}) {
  const now = useNow(200)
  const [step, setStep] = useState({ at, began: at || !since ? now : since })
  if (step.at !== at) setStep({ at, began: now })
  const ms = takes[at] ?? 0
  const later = takes.slice(at + 1).reduce((a, b) => a + b, 0)
  const left = Math.ceil((later + ms * rest((now - step.began) / (ms || 1))) / 1000)
  return (
    <div className="gt-left" role="timer">
      {left > 1 ? (
        <>
          <b role="img" aria-label={`${left}`}>
            <Digits signs={[...`${left}`].map((is) => ({ is }))} />
          </b>
          <span>{plural(left, { one: 'second left', other: 'seconds left' })}</span>
        </>
      ) : (
        <span>{t`Almost there`}</span>
      )}
    </div>
  )
}
