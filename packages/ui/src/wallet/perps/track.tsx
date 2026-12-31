/** How it stands, on a line: where it ends, where they came in, what they set, and the price between them. */
import { t } from '@lingui/core/macro'
import type { Open } from '@stillmine/core/trade/check'
import type { CSSProperties } from 'react'
import { useMoney } from '../bindings.tsx'
import { usdOf } from '../rounds/slips.ts'
import { lineOf } from './sums.ts'

const put = (at: number) => ({ '--at': `${(at * 100).toFixed(2)}%` }) as CSSProperties

export function Track({ of: o, price }: { of: Open; price: number }) {
  const { price: written } = useMoney()
  const { from, now, at } = lineOf(o, price)
  const [low, high] = [Math.min(from, now), Math.max(from, now)]
  const is = written(price)
  return (
    <div
      className="lv-track"
      dir="ltr"
      role="img"
      aria-label={
        o.ends ? t`It ends at ${written(usdOf(o.ends))}. The price is ${is}.` : t`The price is ${is}.`
      }
    >
      <i className="lv-rest" data-ends={!!o.ends || undefined} />
      <i
        className="lv-gone"
        data-lost={now < from || undefined}
        style={{ ...put(low), '--wide': `${((high - low) * 100).toFixed(2)}%` } as CSSProperties}
      />
      <i className="lv-from" style={put(from)} />
      {o.stop && <i className="lv-set" data-is="stop" style={put(at(usdOf(o.stop.at)))} />}
      {o.profit && <i className="lv-set" data-is="profit" style={put(at(usdOf(o.profit.at)))} />}
      <span>
        <i className="lv-knob" style={put(now)} />
      </span>
    </div>
  )
}
