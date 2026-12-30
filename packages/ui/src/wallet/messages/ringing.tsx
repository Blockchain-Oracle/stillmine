/** Beside every page: a price they asked for was reached, and they're in here. */
import { t } from '@lingui/core/macro'
import { thingOf } from '@stillmine/core/market'
import { saidHere, useRang } from '../alerts.ts'
import { useMarket, useMoney } from '../bindings.tsx'
import { useOpen } from '../frame.tsx'
import { Slip, useSlip } from '../paid/slip.tsx'
import { Logo } from '../pieces.tsx'
import { ThingLogo } from '../thing.tsx'

export function Ringing() {
  const [rang, next] = useRang()
  const { now: a, leaves, away } = useSlip(rang, undefined, next)
  const { data: market } = useMarket()
  const { price } = useMoney()
  const open = useOpen()
  if (!a) return null
  const it = thingOf(market?.things ?? [], a.coin)
  return (
    <Slip
      key={a.id}
      plain
      {...{ leaves }}
      face={it ? <ThingLogo of={it} plain /> : <Logo id={a.coin} code={a.name} />}
      title={t`${a.name} is at ${price(a.went.usd)}`}
      text={t`You asked to know at ${saidHere(a)}`}
      onOpen={() => [away(), open(`/coin/${a.coin}`)]}
      onAway={away}
    />
  )
}
