/** What it brings from today on. Home's line shows the past, and this is the same line the other way: drag along it. */
import { t } from '@lingui/core/macro'
import { fromUnits } from '@stillmine/core/money'
import { locale, ltr, percent } from '@stillmine/core/say'
import { useMemo, useState } from 'react'
import { useHide, useNow, useSaved } from '../bindings.tsx'
import { Digits } from '../digits.tsx'
import { BalanceLine, type Touch } from '../line.tsx'
import type { Mark } from '../over-time.ts'
import { brief, codeOf } from '../pieces.tsx'
import { fit } from '../swap/note.tsx'

const DAY = 86_400_000
const YEAR = 365 * DAY
const NOBODY: Mark[] = []

/** "In 7 months", as everybody's own language says it. */
function when(from: number, at: number): string {
  const days = Math.round((at - from) / DAY)
  const say = new Intl.RelativeTimeFormat(locale(), { numeric: 'always' })
  const said =
    days >= 360
      ? say.format(1, 'year')
      : days >= 45
        ? say.format(Math.round(days / 30.4), 'month')
        : say.format(Math.max(days, 1), 'day')
  return said.charAt(0).toLocaleUpperCase(locale()) + said.slice(1)
}

/** `units` of a coin, at today's rate for a year. Without paying anything on what was added: that would be a promise. */
export function Ahead({
  units,
  coin,
  rate,
  short,
}: {
  units: bigint
  coin: string
  rate: number
  /** On a card: low, beside its words. It's either an amount they could lend, or what they lent already. */
  short?: 'could' | 'did' | 'example'
}) {
  const { owner } = useSaved()
  const hide = useHide()
  const [from] = useState(Date.now)
  const [touch, setTouch] = useState<Touch>()
  const has = Number(fromUnits(units))
  const line = useMemo(
    () => ({
      points: [
        [from, has],
        [from + YEAR, has * (1 + rate)],
      ] as [number, number][],
      ...{ gained: has * rate, young: false },
    }),
    [from, has, rate],
  )
  const at = touch?.at ?? from + YEAR
  const sum = ltr(`+${brief(((has * rate * (at - from)) / YEAR).toFixed(7))}\u00a0${codeOf(coin)}`)
  const gain = short === 'did' || short === 'could' ? hide(sum) : sum
  const then = when(from, at)
  const amount = ltr(`${brief(fromUnits(units))}\u00a0${codeOf(coin)}`)
  return (
    <div className="er-ahead" data-short={short}>
      <p>
        <span>
          {!short
            ? then
            : short === 'did'
              ? t`${then}, at ${percent(rate)}`
              : t`${then}, with ${short === 'could' ? hide(amount) : amount}`}
        </span>
        <b>{gain}</b>
      </p>
      <BalanceLine
        {...{ line }}
        of={owner}
        marks={NOBODY}
        says={`${then}: ${gain}`}
        name={t`What it brings, at today’s rate`}
        onTouch={setTouch}
      />
    </div>
  )
}

/** Every place the coin has, and the last ones move: it's the pool's own sum, second by second, from when it was read. */
export function Growing({
  units,
  rate,
  at,
  coin,
}: {
  units: bigint
  rate: number
  at: number
  coin: string
}) {
  const now = useNow(1_000)
  const since = Math.max(0, now / 1_000 - at)
  const grown = units + BigInt(Math.floor((Number(units) * rate * since * 1_000) / YEAR))
  const all = new Intl.NumberFormat(locale(), {
    ...{ minimumFractionDigits: 7, maximumFractionDigits: 7 },
  }).format(fromUnits(grown) as `${number}`)
  return (
    <span style={fit(all.length + 1)}>
      <Digits signs={[...all].map((is, i) => ({ is, quiet: i > all.length - 6 }))} />
      <span className="sr-only">{ltr(`${brief(fromUnits(units))}\u00a0${codeOf(coin)}`)}</span>
    </span>
  )
}
