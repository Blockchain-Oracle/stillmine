/** More Lumens behind a loan, or some of them back: how far they can fall then. */
import { t } from '@lingui/core/macro'
import { fromUnits } from '@stillmine/core/money'
import { ltr } from '@stillmine/core/say'
import { useEffect } from 'react'
import { useOne } from '../amount/one.ts'
import { Amount } from '../amount/rows.tsx'
import { useHide } from '../bindings.tsx'
import { Top, Yes } from '../perps/foot.tsx'
import { brief } from '../pieces.tsx'
import type { Borrowing } from './borrowing.ts'
import { useEarnNow } from './earn-now.ts'
import { whyEarn } from './says.ts'
import { type Task, Then, type TrayOf, Two, useEnds } from './trays.tsx'
import '../market/trade.css'
import '../perps/perps.css'

/** In Lumens. */
const QUICK = [20, 50, 100]
const ONE = 10_000_000n
const many = (units: bigint) => ltr(`${brief(fromUnits(units))}\u00a0XLM`)

export function More({
  of: b,
  back,
  onEnds,
  onTask,
  onMade,
  onClose,
  onUse,
  holds,
}: TrayOf & {
  of: Borrowing
  /** Some of them come back instead. */
  back: boolean
  onEnds: (at: number | undefined) => void
  onTask: (to: Task) => void
}) {
  const written = useEnds(b)
  const hide = useHide()
  const { loan } = b
  const free = back ? b.back : b.xlm
  const usd = b.usd ?? b.price
  const one = useOne({
    coin: { id: 'native', name: 'Lumens', usd },
    free,
    quick: back ? { parts: [25, 50, 75] } : { dollars: QUICK.map((n) => n * (usd ?? 0.1)) },
    begins: back ? (loan.owed > 0n ? 1 : 'max') : { text: '50' },
    empty: free <= 0n,
  })
  const { units } = one
  const all = back && one.max && loan.owed <= 0n
  const down = back ? loan.down - units : loan.down + units
  const ends = loan.owed > 0n ? b.endsAt(down, loan.owed) : undefined
  const it = useEarnNow(
    {
      key: `${back ? 'less' : 'more'} ${one.key}`,
      held: true,
      only: one.over || units < ONE || free <= 0n,
      what: () =>
        units > 0n
          ? {
              ...{ kind: 'earn', does: back ? 'take-back' : 'put-down' },
              ...{ coin: { id: 'native', code: 'XLM' }, amount: `${units}` },
              ...(all && { all: true }),
            }
          : undefined,
    },
    (id) => onMade(id, { ends: ends === undefined ? undefined : written(ends), xlm: units, all }),
  )
  holds.current = it.busy
  useEffect(() => onEnds(ends), [ends, onEnds])
  useEffect(() => () => onEnds(undefined), [onEnds])
  const why =
    free <= 0n
      ? back
        ? t`None of it can come back yet. Pay back some first`
        : t`There are no Lumens in your wallet`
      : !units
        ? t`Type an amount`
        : one.over
          ? back
            ? t`Only ${many(free)} can come back`
            : t`You have ${many(free)}`
          : units < ONE
            ? t`At least ${ltr('1\u00a0XLM')}`
            : undefined
  return (
    <div className="or lv-add ea-tray">
      <Top
        {...(loan.owed > 0n && (back || b.back > ONE)
          ? {}
          : { title: back ? t`Take Lumens back` : t`Add Lumens to your loan` })}
        busy={it.busy}
        onClose={onClose}
      >
        {loan.owed > 0n && (back || b.back > ONE) && (
          <Two
            now={back ? 'less' : 'more'}
            of={[
              ['more', t`Add`],
              ['less', t`Take back`],
            ]}
            off={it.busy}
            onPick={onTask}
          />
        )}
      </Top>
      <Amount
        onUse={onUse}
        {...one.rows(back ? t`Up to ${hide(many(free))}` : t`You have ${hide(many(free))}`)}
      />
      <dl className="or-lines">
        <Then
          name={loan.owed > 0n ? t`Behind your loan` : t`Still there`}
          is={hide(many(loan.down))}
          then={down > 0n ? hide(many(down)) : t`Nothing`}
        />
        {b.ends !== undefined && ends !== undefined && (
          <Then name={t`Ends at`} is={written(b.ends)} then={written(ends)} bad={back} />
        )}
      </dl>
      <Yes
        now={it}
        tone="ink"
        {...{ why, whyOf: whyEarn }}
        says={
          !back
            ? t`Slide to add ${many(units)}`
            : all
              ? t`Slide to take it all back`
              : t`Slide to take back ${many(units)}`
        }
      />
    </div>
  )
}
