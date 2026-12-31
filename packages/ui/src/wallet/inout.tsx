/**
 * What came in and what went out: one column for each day, in above the line and out below it. A swap is neither, and
 * neither is money in the pool that's still theirs. Pressing a column says what that day came to.
 */
import { t } from '@lingui/core/macro'
import type { Home } from '@stillmine/core/read/home'
import type { Move } from '@stillmine/core/read/moves'
import { day, locale, ltr } from '@stillmine/core/say'
import { type CSSProperties, useMemo, useState } from 'react'
import { useAround } from '../data.tsx'
import { useHide, useMoney } from './bindings.tsx'
import { useMoves } from './over-time.ts'
import './inout.css'

const DAY = 86_400_000
/** As far as it goes back: seven days, thirty days or twelve months. */
const LOOKS = ['1W', '1M', '1Y'] as const
type Look = (typeof LOOKS)[number]
/** Milliseconds, about. A wallet from this morning has one picture of its past, not three of the same. */
const BACK: Record<Look, number> = { '1W': 7 * DAY, '1M': 30 * DAY, '1Y': 365 * DAY }
/** Pixels a column has above the line and below it, and what the smallest amount still gets. */
const [UP, DOWN, LEAST] = [66, 42, 5]
/** A sum with more signs than this is written smaller, so both have room. */
const LONG_SUM = 10

interface Column {
  from: number
  to: number
  /** Dollars. */
  came: number
  went: number
}

const dayStart = (at: number, back = 0) => {
  const d = new Date(at)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - back).getTime()
}
const monthStart = (at: number, back = 0) => {
  const d = new Date(at)
  return new Date(d.getFullYear(), d.getMonth() - back, 1).getTime()
}
function columnsOf(look: Look, moves: readonly Move[], prices: Home['prices'], now: number): Column[] {
  const [many, start] = look === '1Y' ? [12, monthStart] : [look === '1W' ? 7 : 30, dayStart]
  const all = Array.from({ length: many }, (_, i): Column => {
    const back = many - 1 - i
    return { from: start(now, back), to: start(now, back - 1), came: 0, went: 0 }
  })
  for (const m of moves) {
    const parts = Object.entries(m.by).filter(([, u]) => u !== '0')
    const out = parts.every(([, u]) => u.startsWith('-'))
    // Both ways at once is a swap.
    if (!parts.length || m.within || (!out && parts.some(([, u]) => u.startsWith('-')))) continue
    const column = all.find((c) => m.at >= c.from && m.at < c.to)
    if (!column) continue
    const worth = parts.reduce((sum, [c, u]) => sum + (Math.abs(Number(u)) / 1e7) * (prices[c]?.usd ?? 0), 0)
    column[out ? 'went' : 'came'] += worth
  }
  return all
}
const sum = (all: readonly Column[], what: 'came' | 'went') => all.reduce((s, c) => s + c[what], 0)

/** The room it takes, before there's an answer. */
export const InOutWaits = () => (
  <div className="io" aria-hidden="true">
    <span className="io-sums">
      <span className="ghost" />
      <span className="ghost" />
    </span>
    <span className="io-days ghost" />
  </div>
)

export function InOut({ home }: { home: Home | undefined }) {
  const q = useMoves(home)
  const { now } = useAround()
  const { money } = useMoney()
  const hide = useHide()
  const today = dayStart(now)
  const prices = home?.prices
  const moves = q.data
  const every = useMemo(
    () => LOOKS.map((look) => columnsOf(look, moves?.list ?? [], prices ?? {}, today)),
    [moves, prices, today],
  )
  const [picked, setPicked] = useState<Look>()
  const [on, setOn] = useState<number>()
  if (!moves) return q.isLoading ? <InOutWaits /> : null
  const age = moves.opened ? now - moves.since : Number.POSITIVE_INFINITY
  const looks = LOOKS.filter((_, i) => !i || age > BACK[LOOKS[i - 1] as Look])
  const has = (l: Look) => (every[LOOKS.indexOf(l)] ?? []).some((c) => c.came || c.went)
  // The shortest one that has something to show.
  const look = picked ?? looks.find(has)
  if (!look) return null
  const all = every[LOOKS.indexOf(look)] as Column[]
  const one = on === undefined ? undefined : all[on]
  const shown = one ? [one] : all
  const [came, went] = [sum(shown, 'came'), sum(shown, 'went')]
  const most = (what: 'came' | 'went') => Math.max(...all.map((c) => c[what]))
  // One measure for both ways, so a column that's twice as long is twice the money.
  const each = Math.min(UP / (most('came') || 1e-9), DOWN / (most('went') || 1e-9))
  const long = (worth: number) => (worth ? Math.max(LEAST, Math.round(worth * each)) : 0)
  const called = (c: Column) =>
    look === '1Y'
      ? new Date(c.from).toLocaleDateString(locale(), { month: 'long' })
      : c.from === today
        ? t`Today`
        : day(c.from, 'short')
  const under = (c: Column, i: number) =>
    look === '1W'
      ? new Date(c.from).toLocaleDateString(locale(), { weekday: 'short' })
      : look === '1Y'
        ? new Date(c.from).toLocaleDateString(locale(), { month: 'narrow' })
        : i % 7 === 1
          ? String(new Date(c.from).getDate())
          : ''
  const said = one
    ? called(one)
    : look === '1W'
      ? t`Last 7 days`
      : look === '1M'
        ? t`Last 30 days`
        : t`Last 12 months`
  const amount = (sign: string, worth: number) => ltr(`${worth ? sign : ''}${hide(money(worth))}`)
  const [into, out] = [amount('+', came), amount('−', went)]
  const wide = Math.max(into.length, out.length) > LONG_SUM
  return (
    <section className="io" data-look={look} aria-label={t`In and out`}>
      <header>
        <p role="status">{said}</p>
        {looks.length > 1 && (
          <span>
            {looks.map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={l === look}
                onClick={() => [setPicked(l), setOn(undefined)]}
              >
                {l}
              </button>
            ))}
          </span>
        )}
      </header>
      <dl className="io-sums" data-long={wide || undefined}>
        <div>
          <dt data-tone="in">
            {t({ message: 'In', context: 'Money that came in, over a column of amounts' })}
          </dt>
          <dd>{into}</dd>
        </div>
        <div>
          <dt data-tone="out">
            {t({ message: 'Out', context: 'Money that went out, over a column of amounts' })}
          </dt>
          <dd>{out}</dd>
        </div>
      </dl>
      <div className="io-days" key={look} style={{ '--many': all.length } as CSSProperties}>
        {all.map((c, i) => (
          <button
            key={c.from}
            type="button"
            aria-pressed={on === i}
            aria-label={`${called(c)}: ${amount('+', c.came)}, ${amount('−', c.went)}`}
            data-quiet={(on !== undefined && on !== i) || undefined}
            onClick={() => setOn(on === i ? undefined : i)}
          >
            <span>
              {c.came > 0 && (
                <i data-tone="in" style={{ height: long(c.came), animationDelay: `${i * 24}ms` }} />
              )}
            </span>
            <span>
              {c.went > 0 && (
                <i data-tone="out" style={{ height: long(c.went), animationDelay: `${i * 24 + 90}ms` }} />
              )}
            </span>
            <small>{under(c, i)}</small>
          </button>
        ))}
      </div>
    </section>
  )
}
