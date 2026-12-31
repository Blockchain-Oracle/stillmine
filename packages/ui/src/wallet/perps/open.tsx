/**
 * Opening a trade: which way, how much, and how many times. What it's about, where it ends and what they could lose are
 * said at once, and the red line on the graph goes along.
 */
import { t } from '@lingui/core/macro'
import type { TradeCoin } from '@stillmine/core/config'
import { ORDER, TRADE } from '@stillmine/core/config'
import { ltr } from '@stillmine/core/say'
import type { By, Open } from '@stillmine/core/trade/check'
import {
  awayFrom,
  costsToClose,
  costsToOpen,
  leastFor,
  leastToOpen,
  mostFor,
  openStops,
  worstOf,
  wouldOpen,
} from '@stillmine/core/trade/sums'
import { type RefObject, useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { Button } from '../../parts.tsx'
import { Amount, useWhole } from '../amount/rows.tsx'
import { useMoney } from '../bindings.tsx'
import type { Pinning } from '../market/aim.ts'
import type { Pull } from '../market/drawing.ts'
import { COPIES_TRADE, LimitRow, NowRow, type Theirs } from '../market/theirs.tsx'
import { useAway } from '../market/trade.tsx'
import { usdOf } from '../rounds/slips.ts'
import { Adding, Top, Yes } from './foot.tsx'
import type { Live } from './live.ts'
import { usePays } from './pays.ts'
import { endsPin, type Pen } from './pins.ts'
import { Strip } from './strip.tsx'
import { endsAway } from './sums.ts'
import { useTradeNow } from './trade-now.ts'
import { farOf, NAME, nameOf, wayOf } from './words.ts'
import '../market/trade.css'

const [QUICK, SMALL] = [
  [10, 25, 50],
  [1, 5, 25],
]

export interface OpenOf {
  on: TradeCoin
  by: By
  most: number
  now: Live | undefined
  long: boolean
  onLong: (long: boolean) => void
  times: number
  onTimes: (times: number) => void
  open: readonly Open[]
  /** Its market has their own small contract by now. */
  made: boolean
  /** How much they've said already, in their own money. */
  begins?: string | undefined
  /** On a phone it goes away again. */
  onClose?: (() => void) | undefined
  /** They use it, so the graph shows where it would end. On a computer it's always there. */
  onUse: () => void
  /** One is on its way already. */
  rests: boolean
  onMade: (id: string, says: { put: number; size: number; moves?: number }) => void
  /** Whether it can't be closed now. */
  holds: RefObject<boolean>
  /** The red line on the graph, once they've touched something. */
  pins: Pinning | undefined
  pen: Pen
  /** The graph's tag tells it where it was pulled. */
  pulled: RefObject<((p: Pull) => void) | undefined>
  /** They do what somebody else did, so theirs is held against it. */
  theirs?: Theirs | undefined
}

export function OpenTray(p: OpenOf) {
  const { on, by, long, times, now, theirs } = p
  const { price, money } = useMoney()
  const whole = useWhole()
  const [here, go] = useLocation()
  const [away, near] = useAway(!p.onClose)
  const [moves, setMoves] = useState(COPIES_TRADE)
  const least = leastFor({ by, long, times })
  const pays = usePays(by, by === 'zenex' ? SMALL : QUICK, least, p.begins)
  const { puts } = pays
  const size = puts * BigInt(times)
  const at = now?.units ?? 0n
  const is = wouldOpen({ by, on, long, times, put: puts || least }, at)
  const it = useTradeNow(
    {
      key: `open ${by} ${on} ${long} ${times} ${moves} ${pays.key}`,
      price: now?.units,
      ...{ held: pays.held, about: pays.about },
      only: pays.empty || !pays.ready || pays.over || puts < least,
      rests: away || p.rests,
      what: (price) =>
        puts > 0n
          ? {
              ...{ kind: 'trade', does: 'open', by, on, long, times, ...pays.paid },
              ...{ price: `${price}`, worst: `${worstOf(price, long, moves)}` },
              ...(by === 'blend' && {
                least: `${leastToOpen(wouldOpen({ by, on, long, times, put: puts }, price), moves)}`,
                ...(!p.made && { first: true as const }),
              }),
            }
          : undefined,
    },
    (id) => p.onMade(id, { put: usdOf(puts), size: usdOf(size), moves }),
  )
  p.holds.current = it.busy

  const name = nameOf(on)
  const stops = openStops({ by, on, long, times, put: puts }, p.open)
  const other = p.open.find((o) => o.by === by && (by !== 'noether' || o.on === on))?.long ?? !long
  const why = !now
    ? t`No price right now`
    : stops === 'open-already'
      ? other
        ? t`Close your long first`
        : t`Close your short first`
      : !puts
        ? t`Type an amount`
        : pays.over
          ? pays.tops
          : stops === 'too-little'
            ? t`At least ${whole(usdOf(least))}`
            : stops
              ? t`At most ${whole(usdOf(by === 'zenex' ? mostFor({ by, times }) : TRADE.biggest))} in one trade`
              : undefined
  // The red line stands where it would end, and pulling it says how many times. More times, and it's nearer.
  const { pins, pen } = p
  // biome-ignore lint/correctness/useExhaustiveDependencies: `pen` is new with every price, and says the same
  useEffect(() => {
    pins?.set({
      list: is.ends ? [endsPin(is.ends, long, pen, true)] : [],
      sees: is.ends && times > 1 ? 'ends' : undefined,
    })
  }, [pins, `${is.ends}`, long, times, pen.rate])
  const nearest = (far: number) =>
    Array.from({ length: p.most }, (_, k) => k + 1).reduce((a, b) => (off(b, far) < off(a, far) ? b : a))
  const off = (n: number, far: number) => Math.abs((endsAway(by, long, n) ?? 1) - far)
  p.pulled.current = (to) => {
    if (to.id !== 'ends' || it.busy || !now) return
    const next =
      to.by !== undefined
        ? Math.max(1, Math.min(p.most, times + to.by * (long ? 1 : -1)))
        : nearest(Math.abs((to.usd ?? 0) / pen.rate / now.usd - 1))
    if (next !== times) p.onTimes(next)
  }

  const costs = usdOf(costsToOpen(by, size))
  /** Zenex takes the same again when it closes, and a cent for each of the two orders. */
  const both = usdOf(costsToOpen(by, size) + costsToClose(by, size) + 2n * ORDER.costs)
  const lost = whole(Math.round(usdOf(puts) * 100) / 100)
  const about = whole(Math.round(usdOf(size) * 100) / 100)
  const far = is.ends && at ? farOf(awayFrom(is.ends, at)) : ''
  const ends = is.ends && price(usdOf(is.ends))
  if (it.adding) return <Adding on={on} title={long ? t`Opening your long` : t`Opening your short`} />
  return (
    // Nothing here is pressed by this. It only says that somebody is near.
    // biome-ignore lint/a11y/noStaticElementInteractions: said above
    <div className="or lv-open" onPointerMove={near} onPointerDown={near} onKeyDown={near}>
      <Top busy={it.busy} onClose={p.onClose}>
        {theirs ? (
          <h3>{t`Copy ${theirs.name}`}</h3>
        ) : (
          <fieldset className="or-sides" data-way={long ? 'buy' : 'sell'}>
            <i aria-hidden="true" />
            {[true, false].map((to) => (
              <button
                key={String(to)}
                type="button"
                aria-pressed={to === long}
                disabled={it.busy}
                onClick={() => [pays.shut(), p.onUse(), p.onLong(to)]}
              >
                {wayOf(to)}
              </button>
            ))}
          </fieldset>
        )}
      </Top>
      <Amount {...pays.rows(it.answer?.way?.costs)} onUse={p.onUse} />
      {!pays.list && (
        <>
          <Strip
            now={times}
            most={p.most}
            says={t`${about} of ${name}`}
            note={times === 1 ? t`No leverage` : t`${times} times your ${lost}`}
            onNow={(n) => [p.onUse(), p.onTimes(n)]}
          />
          <dl className="or-lines">
            {theirs && (
              <>
                <NowRow usd={now?.usd} from={theirs.from} buys={long} than />
                <LimitRow
                  usd={at ? usdOf(worstOf(at, long, moves)) : undefined}
                  {...{ moves, buys: long }}
                  onMoves={(to) => [p.onUse(), setMoves(to)]}
                />
              </>
            )}
            <div>
              <dt>{t`Liquidation price`}</dt>
              <dd data-bad={!!ends || undefined}>
                {!now
                  ? '…'
                  : !ends
                    ? t`None, no price ends it`
                    : long
                      ? t`${ends}, ${far} lower`
                      : t`${ends}, ${far} higher`}
              </dd>
            </div>
            <div>
              <dt>{t`The most you can lose`}</dt>
              <dd>{lost}</dd>
            </div>
            {by === 'zenex' ? (
              <div>
                <dt>{t`To open and close`}</dt>
                <dd>{size ? t`about ${money(both)}` : '…'}</dd>
              </div>
            ) : theirs ? undefined : (
              <div>
                <dt>{t`To open`}</dt>
                <dd>
                  {!size
                    ? t`${ltr('0.05%')}, closing is free`
                    : costs < 0.01
                      ? t`Under 1¢, closing is free`
                      : t`${money(costs)}, closing is free`}
                </dd>
              </div>
            )}
          </dl>
          {by === 'zenex' && (
            <p className="lv-know">
              {t`${NAME.zenex} holds it while it’s open. Nobody outside has checked its newest code, and its owner can pause it.`}
            </p>
          )}
          {pays.empty ? (
            <Button onClick={() => go('/add', { state: { from: here } })}>{t`Add money to trade`}</Button>
          ) : (
            <Yes
              now={it}
              why={why}
              says={long ? t`Slide to long` : t`Slide to short`}
              tone={long ? 'in' : 'out'}
              onYes={pays.stays}
            />
          )}
        </>
      )}
    </div>
  )
}
