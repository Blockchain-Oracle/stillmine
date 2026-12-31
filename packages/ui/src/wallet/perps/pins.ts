/** The prices of a trade that stand on the graph: where they came in, the one that ends it, and the one it's taken at. */
import { t } from '@lingui/core/macro'
import { type Open, wonAt } from '@stillmine/core/trade/check'
import type { Pin } from '../market/drawing.ts'
import { usdOf } from '../rounds/slips.ts'
import { type Goal, timesNow } from './sums.ts'
import { signed, timesOf, wayOf } from './words.ts'

/** How money and prices are written, and what a dollar is in their own. */
export interface Pen {
  rate: number
  price: (usd: number) => string
  whole: (usd: number) => string
}

export const entryPin = (o: Open, { rate }: Pen): Pin => ({
  ...{ id: 'entry', usd: usdOf(o.from) * rate, says: `${wayOf(o.long)} ${timesOf(timesNow(o))}` },
})
/** Everything past the end is lost, so it's coloured on the side the price must not go to. */
export const endsPin = (ends: bigint, long: boolean, { rate, price }: Pen, pulls = false): Pin => ({
  ...{ id: 'ends', usd: usdOf(ends) * rate, says: t`Ends at ${price(usdOf(ends))}` },
  ...{ past: long ? 'under' : 'over', pulls },
})
/** `won`: what they'd have won there, in dollars. Below zero is lost. */
export const goalPin = (
  o: Open,
  goal: Goal,
  at: bigint,
  { rate, whole }: Pen,
  won: number | undefined = usdOf(wonAt(o, at)),
): Pin => {
  const much = won === undefined ? '' : signed(won, whole)
  return {
    ...{ id: goal, usd: usdOf(at) * rate, pulls: true },
    says:
      goal === 'stop'
        ? much
          ? t`Stop loss ${much}`
          : t`Stop loss`
        : much
          ? t`Take profit ${much}`
          : t`Take profit`,
    past: goal === 'profit' ? usdOf(o.from) * rate : o.long ? 'under' : 'over',
  }
}

/** One red line and one green, when nothing is being chosen. The stop comes before the end, so it takes its place. */
export function restPins(o: Open, pen: Pen): Pin[] {
  return [
    entryPin(o, pen),
    ...(o.stop ? [goalPin(o, 'stop', o.stop.at, pen)] : o.ends ? [endsPin(o.ends, o.long, pen)] : []),
    ...(o.profit ? [goalPin(o, 'profit', o.profit.at, pen)] : []),
  ]
}
