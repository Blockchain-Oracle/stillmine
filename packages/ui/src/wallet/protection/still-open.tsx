/** Before they leave with their address: everything only this wallet can end, each with the button that does it. */
import { t } from '@lingui/core/macro'
import { hasAny } from '@stillmine/core/earn/check'
import { isRunning } from '@stillmine/core/flow'
import { fromUnits } from '@stillmine/core/money'
import { type Pooled, pooled } from '@stillmine/core/read/holdings'
import { roundName } from '@stillmine/core/rounds/check'
import { ltr } from '@stillmine/core/say'
import { type Open, thingIdOf } from '@stillmine/core/trade/check'
import type { ReactNode } from 'react'
import { useWhole } from '../amount/rows.tsx'
import { useHide, useHome, useMoney, usePool, useSaved, useWallet } from '../bindings.tsx'
import { earnOn, lentAt } from '../earn/at.ts'
import { namesOf } from '../earn/names.ts'
import { DO } from '../earn/words.ts'
import { useOpen } from '../frame.tsx'
import { perpAt } from '../perps/at.ts'
import { useTrades } from '../perps/mine.ts'
import { timesNow } from '../perps/sums.ts'
import { NAME, titleOf } from '../perps/words.ts'
import { brief, Logo } from '../pieces.tsx'
import { type In, sideOf } from '../rounds/around.tsx'
import { useMine } from '../rounds/mine.ts'
import { usdOf } from '../rounds/slips.ts'
import { nameOf, thingOf } from '../rounds/words.ts'
import { ThingLogo } from '../thing.tsx'

export function useStillOpen() {
  const pool = usePool(true)
  const { data: trades } = useTrades()
  const { data: mine } = useMine()
  const { data: home } = useHome()
  const { actions } = useWallet()
  const moving = actions.some((a) => (a.what.kind === 'earn' || a.what.kind === 'trade') && isRunning(a))
  const [open, there] = [trades?.open ?? [], pooled(pool.data, home?.prices ?? {})]
  const lies = (trades?.waiting ?? []).filter((w) => w.put > 0n)
  return {
    ...{ open, there, lies, bets: mine?.rounds ?? [] },
    /** They can't leave yet. A round pays the address by itself, so that doesn't hold anybody up. */
    any: moving || open.length > 0 || lies.length > 0 || hasAny(pool.data),
    many: open.length + lies.length + there.length,
  }
}

const ENDS: Record<Pooled['as'], 'take-out' | 'take-back' | 'pay-back'> = {
  lent: 'take-out',
  down: 'take-back',
  owed: 'pay-back',
}

export function StillOpen({ of }: { of: ReturnType<typeof useStillOpen> }) {
  const { network } = useSaved()
  const go = useOpen()
  const { money } = useMoney()
  const hide = useHide()
  // What's owed comes first: what stands behind it is only free after that.
  const there = [...of.there].sort((a, b) => Number(b.as === 'owed') - Number(a.as === 'owed'))
  return (
    <ul className="sf-list">
      {of.open.map((o) => (
        <Line
          key={o.id}
          mark={<ThingLogo of={{ id: thingIdOf(o.on), code: o.on }} plain />}
          name={titleOf({ ...o, times: timesNow(o) })}
          says={<PutIn of={o} />}
          act={{
            name: t({ message: 'Close', context: 'End a long or a short' }),
            run: () => go(perpAt(o.on), { trade: o.id, closes: true }),
          }}
        />
      ))}
      {of.lies.map((w) => (
        <Line
          key={w.id}
          mark={<ThingLogo of={{ id: 'native', code: 'XLM' }} plain />}
          name={hide(money(usdOf(w.put)))}
          says={t`Waits at ${NAME.zenex}`}
          act={{
            name: t({ message: 'Take back', context: 'Money for a long or a short that was never opened' }),
            run: () => go(perpAt('XLM')),
          }}
        />
      ))}
      {there.map((p) => {
        const much = ltr(`${hide(brief(fromUnits(p.units)))} ${p.code}`)
        const does = ENDS[p.as]
        return (
          <Line
            key={p.as + p.id + (p.vault ?? '')}
            mark={<Logo id={p.id} code={p.code} />}
            name={much}
            says={
              p.vault
                ? namesOf(p.vault, network).name
                : p.as === 'lent'
                  ? t`Lent out`
                  : p.as === 'down'
                    ? t`Behind your loan`
                    : t`You owe it`
            }
            act={{
              name: DO[does],
              run: () => go('/earn', earnOn(does, p.vault ?? lentAt(network, p.id))),
            }}
          />
        )
      })}
      {of.bets.map((x) => (
        <Line
          key={roundName(x.round)}
          mark={<ThingLogo of={{ id: thingOf(x.round.coin), code: x.round.coin }} plain />}
          name={betOf(x)}
          says={t`${hide(money(usdOf(x.stake.up + x.stake.down)))}. It pays this address by itself`}
        />
      ))}
    </ul>
  )
}
const betOf = ({ round, stake }: In) => {
  const name = nameOf(round.coin)
  return sideOf(stake) === 'up' ? t`${name} up` : t`${name} down`
}
function PutIn({ of }: { of: Open }) {
  const whole = useWhole()
  const hide = useHide()
  const put = hide(whole(Math.round(usdOf(of.put) * 100) / 100))
  return t`${put} put in`
}
const Line = ({
  mark,
  name,
  says,
  act,
}: {
  mark: ReactNode
  name: string
  says: ReactNode
  act?: { name: string; run: () => void }
}) => (
  <li className="sf-row">
    {mark}
    <span className="pk-what">
      <b>{name}</b>
      <small>{says}</small>
    </span>
    {act && (
      <button type="button" className="sf-too" onClick={act.run}>
        {act.name}
      </button>
    )}
  </li>
)
