/** Closing all of it, or a part. The money that comes back is the largest thing on it. */
import { plural, t } from '@lingui/core/macro'
import { ORDER, TRADE } from '@stillmine/core/config'
import { fromUnits } from '@stillmine/core/money'
import { holdings } from '@stillmine/core/read/holdings'
import { ltr } from '@stillmine/core/say'
import { dollarIn, worthAt } from '@stillmine/core/trade/check'
import { freesAt, leastBack, mayClosePart, partOf, worstOf } from '@stillmine/core/trade/sums'
import { useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { Button } from '../../parts.tsx'
import { useWhole } from '../amount/rows.tsx'
import { useHide, useHome, useMoney, useNow, useSaved, useWallet } from '../bindings.tsx'
import { brief, codeOf } from '../pieces.tsx'
import { usdOf } from '../rounds/slips.ts'
import type { ChangeOf } from './add.tsx'
import { Adding, Top, Yes } from './foot.tsx'
import { restPins } from './pins.ts'
import { useTradeNow } from './trade-now.ts'
import { NAME } from './words.ts'
import '../market/trade.css'

const PARTS = [25, 50, 100] as const

export function CloseTray({ of: o, now, pen, pins, onClose, rests, onMade, holds }: ChangeOf) {
  const { network } = useSaved()
  const { data: home } = useHome()
  const { actions } = useWallet()
  const { money } = useMoney()
  const whole = useWhole()
  const hide = useHide()
  const [, go] = useLocation()
  const [part, setPart] = useState<number>(100)
  const dollar = dollarIn(network, o.by)
  const back = now ? partOf(worthAt(o, now.units), part) : 0n
  // So far down that what it's worth can't pay the loan. What they lay down for that comes back in the same step.
  const [brings, setBrings] = useState(false)
  const lent = o.long ? -o.fixed : -o.coins
  const owed = lent > 0n ? (lent * 101n) / 100n : 0n
  const lays = o.long ? dollar : 'native'
  const canLay = (home ? holdings(home, actions) : []).some((h) => h.id === lays && h.free >= owed)
  const zenex = o.by === 'zenex'
  // It closes nothing in the first half minute, and wants a cent for the order.
  const clock = useNow(1_000)
  const left = zenex ? Math.ceil((o.since ?? 0) + ORDER.locked + 1 - clock / 1_000) : 0
  const has = home && holdings(home, actions).find((h) => h.id === dollar)
  const short = zenex && !!home && (has?.free ?? 0n) < ORDER.costs
  const it = useTradeNow(
    {
      key: `close ${o.id} ${o.version} ${part} ${brings}`,
      price: now?.units,
      held: !!home?.coins.some((c) => c.id === dollar),
      ...{ only: !home || left > 0 || short, rests },
      what: (price) => ({
        ...{ kind: 'trade', does: 'close', by: o.by, on: o.on, long: o.long, times: o.times },
        ...{ id: o.id, version: o.version, coin: { id: dollar, code: codeOf(dollar) } },
        ...{ amount: `${partOf(worthAt(o, price), part)}`, part },
        ...(part < 100 && o.by !== 'blend' && { size: `${partOf(o.size, part)}` }),
        ...(part < 100 && zenex && { frees: `${freesAt(o, price, part)}` }),
        ...(brings && { brings: `${owed}` }),
        ...{ price: `${price}`, worst: `${worstOf(price, !o.long)}`, least: `${leastBack(o, price, part)}` },
      }),
    },
    (id) => onMade(id, { put: usdOf(partOf(o.put, part)), size: usdOf(partOf(o.size, part)) }),
  )
  holds.current = it.busy
  // biome-ignore lint/correctness/useExhaustiveDependencies: `o` and `pen` are new with every price, and say the same
  useEffect(() => pins.set({ list: restPins(o, pen) }), [pins, o.id, o.version, pen.rate])

  const few = PARTS.every((n) => n === 100 || !mayClosePart(o, n))
  if (it.adding) return <Adding on={o.on} title={o.long ? t`Closing your long` : t`Closing your short`} />
  return (
    <div className="or lv-close">
      <Top title={o.long ? t`Close your long` : t`Close your short`} busy={it.busy} onClose={onClose} />
      <p className="lv-back">
        <b>{now ? hide(money(usdOf(back))) : '—'}</b>
        <small>
          {part < 100 ? t`comes back, ${ltr(`${100 - part}%`)} stays open` : t`comes back to your wallet`}
        </small>
      </p>
      <fieldset className="am-quick lv-parts" aria-label={t`How much of it`}>
        {PARTS.map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={n === part}
            disabled={it.busy || !mayClosePart(o, n)}
            onClick={() => setPart(n)}
          >
            {n === 100 ? t({ message: 'All', context: 'Closing all of a trade' }) : ltr(`${n}%`)}
          </button>
        ))}
      </fieldset>
      {few && (
        <p className="lv-know">
          {t`At least ${whole(usdOf(zenex ? ORDER.least : TRADE.least))} has to stay in`}
        </p>
      )}
      {it.no?.code === 'bring-money' && canLay && (
        <Button quiet onClick={() => setBrings(true)}>
          {t`Lend it ${ltr(`${brief(fromUnits(owed))} ${codeOf(lays)}`)} for this step`}
        </Button>
      )}
      {short ? (
        <Button onClick={() => go('/swap')}>{t`Swap for 1¢ of USDC first. ${NAME.zenex} asks for it`}</Button>
      ) : (
        <Yes
          now={it}
          why={
            !now
              ? t`No price right now`
              : left > 0
                ? plural(left, { one: 'It can close in # second', other: 'It can close in # seconds' })
                : undefined
          }
          says={t`Slide to close`}
          tone="ink"
        />
      )}
    </div>
  )
}
