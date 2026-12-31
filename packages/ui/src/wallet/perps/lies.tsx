/** An order Zenex has and hasn't filled: on its way, or never taken, and then its money comes back with one yes. */
import { t } from '@lingui/core/macro'
import { dollarIn } from '@stillmine/core/trade/check'
import type { Waiting } from '@stillmine/core/trade/read'
import type { RefObject } from 'react'
import { Button, Spinner } from '../../parts.tsx'
import { useHide, useMoney, useNow, useSaved } from '../bindings.tsx'
import { codeOf } from '../pieces.tsx'
import { usdOf } from '../rounds/slips.ts'
import type { Said } from './add.tsx'
import { isLate, waitsFor } from './fills.ts'
import { Top, Yes } from './foot.tsx'
import type { Live } from './live.ts'
import { useTradeNow } from './trade-now.ts'
import { NAME } from './words.ts'
import '../market/trade.css'

export function Lies({ of: w, soon, off, onBack }: LiesOf) {
  const { money } = useMoney()
  const put = useHide()(money(usdOf(w.put)))
  const late = isLate(w, useNow())
  return (
    <div className="lv-now" data-waits="">
      {soon && <Spinner />}
      <span>
        <b>{soon ? goes(w) : t`${put} is at ${NAME.zenex}`}</b>
        <small>{soon ? waitsFor(w.does, late) : t`It was never opened`}</small>
      </span>
      {!soon && <Button disabled={off} onClick={onBack}>{t`Take it back`}</Button>}
    </div>
  )
}
interface LiesOf {
  of: Waiting
  /** It can still be filled. */
  soon: boolean
  off: boolean
  onBack: () => void
}
const goes = ({ does, long }: Waiting) =>
  does === 'add'
    ? t`Adding money`
    : does === 'close'
      ? long
        ? t`Closing your long`
        : t`Closing your short`
      : long
        ? t`Opening your long`
        : t`Opening your short`

export function BackTray({
  of: w,
  now,
  onClose,
  rests,
  onMade,
  holds,
}: {
  of: Waiting
  now: Live | undefined
  onClose: () => void
  rests: boolean
  onMade: (id: string, says: Said) => void
  holds: RefObject<boolean>
}) {
  const { network } = useSaved()
  const { money } = useMoney()
  const dollar = dollarIn(network, 'zenex')
  const it = useTradeNow(
    {
      key: `undo ${w.id}`,
      price: now?.units,
      ...{ held: true, rests },
      what: () => ({
        ...{ kind: 'trade', does: 'undo', by: 'zenex', on: 'XLM', long: w.long, times: 1 },
        ...{ id: w.id, least: `${w.put}`, coin: { id: dollar, code: codeOf(dollar) }, amount: `${w.put}` },
      }),
    },
    (id) => onMade(id, { put: usdOf(w.put) }),
  )
  holds.current = it.busy
  return (
    <div className="or">
      <Top title={t`Take your money back`} busy={it.busy} onClose={onClose} />
      <dl className="or-lines">
        <div>
          <dt>{t`You get back`}</dt>
          <dd>{money(usdOf(w.put))}</dd>
        </div>
      </dl>
      <Yes
        now={it}
        why={now ? undefined : t`No price right now`}
        says={t`Slide to take it back`}
        tone="ink"
      />
    </div>
  )
}
