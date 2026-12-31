/** On Home, under Trades: every long and short that's open, and every round their money is in. */
import { t } from '@lingui/core/macro'
import { roundName } from '@stillmine/core/rounds/check'
import { ltr } from '@stillmine/core/say'
import { type Open, thingIdOf, wonAt, worthAt } from '@stillmine/core/trade/check'
import { useWhole } from './amount/rows.tsx'
import { useHide, useMoney } from './bindings.tsx'
import { useOpen } from './frame.tsx'
import { perpAt } from './perps/at.ts'
import { timesNow } from './perps/sums.ts'
import { nameOf, signed, titleOf } from './perps/words.ts'
import type { useRides } from './rides.ts'
import { type In, sideOf, useRun, useSays } from './rounds/around.tsx'
import { roundAt } from './rounds/at.ts'
import { usdOf } from './rounds/slips.ts'
import { TimeRing } from './rounds/time-ring.tsx'
import { nameOf as coinName, thingOf } from './rounds/words.ts'
import { ThingLogo } from './thing.tsx'

export function Riding({ of }: { of: ReturnType<typeof useRides> }) {
  return (
    <ul>
      {of.open.map((o) => (
        <li key={o.id}>
          <Trade of={o} now={of.price(o.on)} />
        </li>
      ))}
      {of.rounds?.rounds.map((x) => (
        <li key={roundName(x.round)}>
          <Bet of={x} />
        </li>
      ))}
    </ul>
  )
}

function Trade({ of: o, now }: { of: Open; now: bigint | undefined }) {
  const open = useOpen()
  const { money, price } = useMoney()
  const whole = useWhole()
  const hide = useHide()
  const won = now === undefined ? undefined : usdOf(wonAt(o, now))
  const [size, name] = [hide(whole(Math.round(usdOf(o.size)))), nameOf(o.on)]
  const ends = o.ends && price(usdOf(o.ends))
  return (
    <button type="button" className="sc-row" onClick={() => open(perpAt(o.on), { trade: o.id })}>
      <ThingLogo of={{ id: thingIdOf(o.on), code: o.on }} plain />
      <span className="sc-what">
        <b>{titleOf({ ...o, times: timesNow(o) })}</b>
        <small>{ends ? t`Ends at ${ends}` : t`${size} of ${name}`}</small>
      </span>
      <span className="wl-worth">
        <b>{hide(money(usdOf(now === undefined ? o.put : worthAt(o, now))))}</b>
        {won !== undefined && (
          <small data-tone={Math.abs(won) < 0.005 ? undefined : won > 0 ? 'in' : 'out'}>
            {hide(signed(won, money))}
          </small>
        )}
      </span>
    </button>
  )
}

function Bet({ of }: { of: In }) {
  const { round, stake } = of
  const open = useOpen()
  const { money } = useMoney()
  const hide = useHide()
  const run = useRun(of)
  const says = useSays(of, run)
  const name = coinName(round.coin)
  const both = stake.up > 0n && stake.down > 0n
  return (
    <button type="button" className="sc-row" onClick={() => open(roundAt(round))}>
      <span className="wl-rung">
        <ThingLogo of={{ id: thingOf(round.coin), code: round.coin }} plain />
        <TimeRing part={run.part} how={run.how} />
      </span>
      <span className="sc-what">
        <b>{both ? t`${name} both ways` : sideOf(stake) === 'up' ? t`${name} up` : t`${name} down`}</b>
        <small data-tone={run.how === 'ahead' ? 'in' : run.how === 'behind' ? 'out' : undefined}>
          {says}
        </small>
      </span>
      <span className="wl-worth">
        <b>{ltr(hide(money(usdOf(stake.up + stake.down))))}</b>
        <small>{t`put in`}</small>
      </span>
    </button>
  )
}
