/** Paying a loan back, or some of it. With the last of it, the Lumens behind it come home in the same step. */
import { t } from '@lingui/core/macro'
import { SWAP } from '@stillmine/core/config'
import { allOwed } from '@stillmine/core/earn/sums'
import { fromUnits } from '@stillmine/core/money'
import { ltr } from '@stillmine/core/say'
import { useEffect } from 'react'
import { useGoes } from '../amount/pays.ts'
import { Amount, useWhole } from '../amount/rows.tsx'
import { useHide, useMoney, useSaved } from '../bindings.tsx'
import { Top, Yes } from '../perps/foot.tsx'
import { brief, codeOf } from '../pieces.tsx'
import { usdOf } from '../rounds/slips.ts'
import type { Borrowing } from './borrowing.ts'
import { useEarnNow } from './earn-now.ts'
import { nameIn } from './put-in.tsx'
import { whyEarn } from './says.ts'
import { paidWith, type Task, Then, type TrayOf, Two, useEnds } from './trays.tsx'
import '../market/trade.css'
import '../perps/perps.css'

const QUICK = [10, 25, 50]
/** Another coin makes up a tenth of it at most. */
const SHORT = 10n
/** A cent, in units of one dollar. */
const CENT = 100_000n
const XLM = { id: 'native', code: 'XLM' }

export function PayBack({
  of: b,
  circles,
  onEnds,
  onTask,
  onMade,
  onClose,
  onUse,
  holds,
}: TrayOf & {
  of: Borrowing
  circles: string
  onEnds: (at: number | undefined) => void
  onTask: (to: Task) => void
}) {
  const { network } = useSaved()
  const { money } = useMoney()
  const written = useEnds(b)
  const whole = useWhole()
  const hide = useHide()
  const { loan } = b
  const goes = useGoes({
    own: {
      id: b.borrows,
      name: nameIn({ coin: b.borrows, how: 'pool', way: { by: 'blend' } as never }, circles),
      usd: 1,
    },
    quick: QUICK,
    least: CENT,
    cap: loan.owed,
  })
  const { puts, pays } = goes
  /** It grows by the second, so all of it takes a speck more, and that has to be there too. */
  const speck = allOwed(loan.owed)
  const misses = pays.own ? speck - pays.units : 0n
  // Whoever kept what they borrowed always owes a little more than that. Another coin of theirs makes it up.
  const helper = goes.max && misses > 0n && misses * SHORT <= speck ? goes.helps(misses) : undefined
  const all = loan.owed > 0n && (!!helper || (misses <= 0n && (goes.full || puts >= loan.owed)))
  const usd = helper ? b.owed : goes.usd
  const left = loan.owed - puts
  const at = all ? undefined : b.endsAt(loan.down, left)
  // With next to nothing owed, no fall is deep enough.
  const ends = b.comes(at)
  const small = usd < 0.0095
  const xlm = ltr(`${brief(fromUnits(loan.down))}\u00a0XLM`)
  const it = useEarnNow(
    {
      key: `back ${goes.key} ${all} ${helper?.id ?? ''}`,
      held: true,
      only: goes.empty || !goes.ready || goes.over || small || (!all && puts >= loan.owed),
      what: () =>
        puts > 0n
          ? {
              ...{ kind: 'earn', does: 'pay-back', coin: { id: b.borrows, code: codeOf(b.borrows) } },
              amount: `${all ? speck : puts}`,
              ...(all && {
                all: true,
                ...(loan.down > 0n && { home: { coin: XLM, amount: `${loan.down}` } }),
              }),
              ...(helper
                ? {
                    pays: {
                      ...{ coin: { id: helper.id, code: helper.code }, amount: `${helper.units}` },
                      ...{ route: '', costs: '0', moves: SWAP.usual },
                      own: `${speck - (misses > CENT ? misses : CENT)}`,
                    },
                  }
                : paidWith(pays, SWAP.usual)),
            }
          : undefined,
    },
    (id) =>
      onMade(id, {
        usd,
        all,
        ends: ends === undefined ? undefined : written(ends),
        ...(all && { xlm: loan.down }),
      }),
  )
  holds.current = it.busy
  useEffect(() => onEnds(ends), [ends, onEnds])
  useEffect(() => () => onEnds(undefined), [onEnds])

  const owes = money(b.owed)
  const why = !goes.ready
    ? undefined
    : goes.empty
      ? t`There’s no money in your wallet to pay it back with`
      : !puts
        ? t`Type an amount`
        : goes.over
          ? usd > b.owed
            ? t`You owe ${owes}`
            : goes.tops
          : !all && puts >= loan.owed
            ? t`Paying it all back takes ${money(usdOf(allOwed(loan.owed)))}`
            : undefined
  const costs = it.answer?.pays?.costs
  const rows = goes.rows(helper ? undefined : costs)
  const owing = usdOf(left > 0n ? left : 0n)
  return (
    <div className="or lv-add ea-tray" data-net={network}>
      <Top busy={it.busy} onClose={onClose}>
        <Two
          now="back"
          of={[
            ['back', t`Pay back`],
            ['borrow', t`Borrow more`],
          ]}
          off={it.busy}
          onPick={onTask}
        />
      </Top>
      <Amount onUse={onUse} {...rows} has={t`You owe ${hide(owes)}`} />
      {!goes.list && (
        <>
          <dl className="or-lines">
            <div>
              <dt>{t`You’d still owe`}</dt>
              <dd>{all ? t`Nothing` : owing < 0.01 ? t`Less than ${money(0.01)}` : hide(money(owing))}</dd>
            </div>
            {helper && (
              <div>
                <dt>{t`The last bit`}</dt>
                <dd>{costs ? ltr(`${brief(fromUnits(BigInt(costs)))}\u00a0${helper.code}`) : '—'}</dd>
              </div>
            )}
            {all ? (
              loan.down > 0n && (
                <div>
                  <dt>{t`Back in your wallet`}</dt>
                  <dd>{hide(xlm)}</dd>
                </div>
              )
            ) : b.ends !== undefined && ends !== undefined ? (
              <Then name={t`Ends at`} is={written(b.ends)} then={written(ends)} />
            ) : null}
          </dl>
          <Yes
            now={it}
            tone="ink"
            {...{ why, whyOf: whyEarn }}
            says={all ? t`Slide to pay it all back` : t`Slide to pay back ${whole(usd)}`}
            onYes={goes.stays}
          />
        </>
      )}
    </div>
  )
}
