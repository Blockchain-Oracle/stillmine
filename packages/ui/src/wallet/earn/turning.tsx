/** A sum that grows by the second: whole cents large, and five more places after them that turn by themselves. */
import { locale } from '@stillmine/core/say'
import type { CSSProperties } from 'react'
import { useMoney, useNow, useWallet } from '../bindings.tsx'
import { Digits, type Sign } from '../digits.tsx'

/** Currencies write their own marks for direction, and those turn an amount round. */
const MARKS = /[\u200e\u200f\u061c]/g
const TAIL = 5
/** More signs than this take a smaller size. */
const FITS = 7

export function Turning({
  usd,
  from,
  a,
  still,
  sign = '',
}: {
  /** In dollars, at that moment, and how much more in a second. */
  usd: number
  from: number
  a: number
  /** It stands still: no connection, or a finger is on another week. */
  still?: boolean
  sign?: string
}) {
  const now = useNow(1_000)
  const { parts, money } = useMoney()
  const { hidden } = useWallet().prefs
  if (hidden) return <p className="ea-big">•••••</p>
  const { value, format } = parts(usd + (still ? 0 : Math.max(0, now - from) / 1_000) * a)
  const intl = new Intl.NumberFormat(locale(), format as Intl.NumberFormatOptions)
  const places = intl.resolvedOptions().maximumFractionDigits ?? 2
  const [size, tens] = [Math.abs(value), 10 ** places]
  // Cut, and never rounded: the places after them say the rest.
  const whole = Math.floor(size * tens + 1e-7) / tens
  const rest = Math.max(0, Math.floor((size - whole) * tens * 10 ** TAIL))
  const all = intl.formatToParts(whole)
  const end = all.findLastIndex((x) => ['integer', 'fraction'].includes(x.type))
  const signsOf = (list: typeof all): Sign[] =>
    list.flatMap((x) => [...x.value.replace(MARKS, '')].map((is) => ({ is })))
  const before: Sign[] = [
    ...[...(value < 0 ? '−' : sign)].map((is) => ({ is })),
    ...signsOf(all.slice(0, end + 1)),
  ]
  const after = signsOf(all.slice(end + 1))
  const tail = [...String(Math.min(rest, 10 ** TAIL - 1)).padStart(TAIL, '0')].map((is) => ({ is }))
  return (
    <p
      className="ea-big"
      data-off={still || undefined}
      data-long={before.length + after.length > FITS || undefined}
      style={{ '--signs': before.length + after.length } as CSSProperties}
      dir="ltr"
    >
      <span className="sr-only">{money(value < 0 ? -whole : whole)}</span>
      <Digits signs={before} />
      <span className="ea-tail">
        <Digits signs={tail} />
      </span>
      {after.length > 0 && <Digits signs={after} still />}
    </p>
  )
}

/** One that doesn't turn: what it could bring, or what a week in the year had. */
export function Sum({ says, quiet }: { says: string; quiet?: boolean }) {
  const signs = [...says.replace(MARKS, '').replace(/[\u2066-\u2069]/g, '')].map((is) => ({ is }))
  return (
    <p
      className="ea-big"
      data-long={signs.length > FITS || undefined}
      data-quiet={quiet || undefined}
      dir="ltr"
    >
      <span className="sr-only">{says}</span>
      <Digits signs={signs} />
    </p>
  )
}
