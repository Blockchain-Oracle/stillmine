/** What stands beside a line: whom they're touching, when that was, and how far back it goes. Home's line, and each coin's. */
import { t } from '@lingui/core/macro'
import { SPANS, type Span } from '@stillmine/core/read/price'
import { day, locale, ltr } from '@stillmine/core/say'
import type { CSSProperties, ReactNode } from 'react'
import type { Icon } from '../icons.tsx'
import { useCalled, useHide } from './bindings.tsx'
import { DID } from './earn/words.ts'
import { note } from './note.tsx'
import type { Mark } from './over-time.ts'
import { brief, codeOf } from './pieces.tsx'

/** "Today, 14:05", or the day alone where a day is less than a finger's width. */
export function moment(at: number, span: Span) {
  const now = Date.now()
  const time = new Date(at).toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' })
  const midnight = new Date(now).setHours(0, 0, 0, 0)
  if (at >= midnight) return t`Today, ${time}`
  if (at >= midnight - 86_400_000) return t`Yesterday, ${time}`
  return span === '1W' ? `${day(at, 'short')}, ${time}` : day(at, 'long')
}
export const signed = (n: number, say: (n: number) => string) =>
  ltr(`${n < 0 ? '−' : '+'}${say(Math.abs(n))}`)

/** One payment, or one swap, in words. */
export function useTeller(): (m: Mark) => string {
  const hide = useHide()
  const called = useCalled()
  const of = (coin: string, amount: string) => ltr(`${hide(brief(amount))}\u00a0${codeOf(coin)}`)
  return (m) => {
    if (m.does) return ltr(`${DID[m.does]} · ${of(m.coin, m.amount)}`)
    if (m.gave) return t`Swapped ${of(m.gave.coin, m.gave.amount)} for ${of(m.coin, m.amount)}`
    const name = m.name ?? called(m.who ?? '')
    return m.worth < 0
      ? t`${ltr(`−${of(m.coin, m.amount)}`)} to ${name}`
      : t`${ltr(`+${of(m.coin, m.amount)}`)} from ${name}`
  }
}

/** Only as far back as there's something to see. A wallet from today has one picture of it, and needs no choice. */
export function Spans({
  spans,
  span,
  onPick,
}: {
  spans: readonly Span[]
  span: Span
  onPick: (s: Span) => void
}) {
  if (spans.length < 2) return <div className="hm-spans" />
  return (
    <div
      className="hm-spans"
      role="radiogroup"
      aria-label={t`How far back`}
      style={{ '--n': spans.length, '--now': Math.max(0, spans.indexOf(span)) } as CSSProperties}
    >
      <i />
      {SPANS.filter((s) => spans.includes(s)).map((s) => (
        // biome-ignore lint/a11y/useSemanticElements: a pill slides under them, and the phone's app draws them too
        <button key={s} type="button" role="radio" aria-checked={s === span} onClick={() => onPick(s)}>
          {s}
        </button>
      ))}
    </div>
  )
}

export type Act = [
  name: string,
  Icon: Icon,
  press: () => void,
  main?: boolean,
  disabled?: boolean,
  is?: string,
  /** Why it can't be done yet. It's there, faint, and a press says this. */
  waits?: string | undefined,
]
/** The round buttons under a line. On a computer they're pills. `away`: nothing can be done, and their room stays. */
export const Round = ({ acts, wide, away }: { acts: Act[]; wide: boolean; away?: boolean }): ReactNode => (
  <div className="hm-acts" data-away={away || undefined}>
    {acts.map(([name, Icon, press, main, disabled, is, waits]) => (
      <button
        key={name}
        type="button"
        data-main={main || undefined}
        data-is={wide ? is : undefined}
        disabled={disabled}
        aria-disabled={!!waits || undefined}
        onClick={waits ? () => note(waits) : press}
      >
        {/* Whoever is shown round is brought to it. */}
        <span data-is={wide ? undefined : is}>
          <Icon size={wide ? 20 : 23} />
        </span>
        {name}
      </button>
    ))}
  </div>
)
