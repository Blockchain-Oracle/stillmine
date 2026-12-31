/** More money behind an open trade: where it ended before, and where it ends then. */
import { t } from '@lingui/core/macro'
import { ONE, type Open } from '@stillmine/core/trade/check'
import { awayFrom, withMore } from '@stillmine/core/trade/sums'
import { type ReactNode, type RefObject, useEffect } from 'react'
import { useLocation } from 'wouter'
import { Forth } from '../../icons/bold-more.tsx'
import { Button } from '../../parts.tsx'
import { Amount, useWhole } from '../amount/rows.tsx'
import { useMoney } from '../bindings.tsx'
import type { Pinning } from '../market/aim.ts'
import { usdOf } from '../rounds/slips.ts'
import { perpAt } from './at.ts'
import { Adding, Top, Yes } from './foot.tsx'
import type { Live } from './live.ts'
import { usePays } from './pays.ts'
import { endsPin, entryPin, type Pen } from './pins.ts'
import { useTradeNow } from './trade-now.ts'
import { farOf } from './words.ts'
import '../market/trade.css'

const QUICK = [5, 10, 25]

export interface ChangeOf {
  of: Open
  now: Live | undefined
  pen: Pen
  pins: Pinning
  onClose: () => void
  rests: boolean
  onMade: (id: string, says: Said) => void
  holds: RefObject<boolean>
}
/** What was slid for, in dollars, for the words that come after it. */
export interface Said {
  put?: number
  size?: number
  goal?: 'stop' | 'profit'
  off?: boolean
  money?: number
  at?: number
  /** How far behind the price the stop follows, as a part of it. */
  follows?: number
  /** How far the price could still move, in hundredths of a percent. */
  moves?: number
}

export function AddTray({ of: o, now, pen, pins, onClose, rests, onMade, holds }: ChangeOf) {
  const { price } = useMoney()
  const whole = useWhole()
  const [, go] = useLocation()
  const pays = usePays(o.by, QUICK, ONE)
  const { puts } = pays
  const it = useTradeNow(
    {
      key: `add ${o.id} ${o.version} ${pays.key}`,
      price: now?.units,
      ...{ held: pays.held, about: pays.about, rests },
      only: pays.empty || !pays.ready || pays.over || puts < ONE,
      what: () =>
        puts > 0n
          ? {
              ...{ kind: 'trade', does: 'add', by: o.by, on: o.on, long: o.long, times: o.times },
              ...{ id: o.id, version: o.version, ...pays.paid },
            }
          : undefined,
    },
    (id) => {
      const ends = withMore(o, puts).ends
      onMade(id, { put: usdOf(puts), ...(ends && { at: usdOf(ends) }) })
    },
  )
  holds.current = it.busy

  const then = withMore(o, puts)
  const next = then.ends
  // The red line moves away while they choose.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `o` and `pen` are new with every price, and say the same
  useEffect(() => {
    pins.set({
      list: [entryPin(then, pen), ...(next ? [endsPin(next, o.long, pen)] : [])],
      sees: next ? 'ends' : undefined,
    })
  }, [pins, `${next}`, `${o.from}`, pen.rate])

  const why = !now
    ? t`No price right now`
    : !puts
      ? t`Type an amount`
      : pays.over
        ? pays.tops
        : puts < ONE
          ? t`At least ${whole(1)}`
          : undefined
  const at = (ends?: bigint) => (ends ? price(usdOf(ends)) : t`None`)
  const far = (ends?: bigint) => (ends && now ? farOf(awayFrom(ends, now.units)) : t`No price ends it`)
  const put = (n: bigint) => whole(Math.round(usdOf(n) * 100) / 100)
  if (it.adding) return <Adding on={o.on} title={t`Adding ${put(puts)}`} />
  return (
    <div className="or lv-add">
      <Top
        title={o.long ? t`Add money to your long` : t`Add money to your short`}
        busy={it.busy}
        onClose={onClose}
      />
      <Amount {...pays.rows(it.answer?.way?.costs)} />
      {!pays.list && (
        <>
          <dl className="or-lines">
            <Then
              name={t`Liquidation price`}
              is={at(o.ends)}
              then={puts ? at(next) : undefined}
              bad={!!next}
            />
            <Then name={t`How far that is`} is={far(o.ends)} then={puts ? far(next) : undefined} />
            <Then
              name={t`The most you can lose`}
              is={put(o.put)}
              then={puts ? put(o.put + puts) : undefined}
            />
          </dl>
          {pays.empty ? (
            <Button
              onClick={() => go('/add', { state: { from: perpAt(o.on) } })}
            >{t`Add money to your wallet`}</Button>
          ) : (
            <Yes now={it} tone="ink" why={why} says={t`Slide to add`} onYes={pays.stays} />
          )}
        </>
      )}
    </div>
  )
}

/** How it is, and how it would be. */
function Then({
  name,
  is,
  then,
  bad,
}: {
  name: string
  is: string
  then: string | undefined
  bad?: boolean
}) {
  const after: ReactNode = then !== undefined && then !== is && (
    <>
      <Forth size={13} />
      <span>{then}</span>
    </>
  )
  return (
    <div>
      <dt>{name}</dt>
      <dd data-bad={bad}>
        {after ? <s>{is}</s> : is}
        {after}
      </dd>
    </div>
  )
}
