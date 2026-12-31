/** Threads on a line: a small picture of how somebody did, and their whole month with a finger along it. */
import { plural, t } from '@lingui/core/macro'
import { soFar, sumsOf, type Trade } from '@stillmine/core/market/results'
import type { Lately } from '@stillmine/core/social'
import { type ReactNode, useMemo, useState } from 'react'
import { useHide } from '../bindings.tsx'
import { useWide } from '../frame.tsx'
import { weaves } from '../market/tint.ts'
import { ThingLogo } from '../thing.tsx'
import { useThing } from './asks.ts'
import { hangSwaps, hangThreads, sizeOf } from './hang.ts'
import { useAlong, useSize } from './live.tsx'
import { agoOf, coinOf, dayOf, spanOf, timesSaid, tradeName, useCents } from './words.tsx'

/** How wide and tall the small one is: on a narrow phone, a phone and a computer. */
const [NARROW, PHONE, WIDE] = [
  [42, 38],
  [72, 38],
  [220, 46],
] as const
const FEW_PIXELS = 375
const DAY = 86_400
const MONTH = 30 * DAY

export function Tiny({ line }: { line: readonly number[] }) {
  const wide = useWide()
  const [w, h] = wide ? WIDE : window.innerWidth <= FEW_PIXELS ? NARROW : PHONE
  const { threads, zero, thick } = useMemo(() => hangThreads({ won: line, wide: w, tall: h }), [line, w, h])
  return (
    <svg className="so-tiny" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {threads.map((p) => (
        <path key={p.i} data-tone={p.up ? 'up' : 'down'} d={p.d} strokeWidth={thick} />
      ))}
      <path className="so-floor" d={`M0 ${zero.toFixed(1)}H${w}`} />
    </svg>
  )
}

/** A number as large as the page has room for, and what it's about. */
export const Big = ({
  sum,
  tone,
  long,
  children,
}: {
  sum: string
  tone?: 'out' | 'in' | undefined
  long?: boolean
  children: ReactNode
}) => (
  <div className="so-big">
    <b data-tone={tone === 'out' ? tone : undefined} data-long={long || sum.length > LONG_SUM || undefined}>
      {sum}
    </b>
    <p>{children}</p>
  </div>
)
const LONG_SUM = 9

/** The last thirty days, trade by trade. A finger along it opens each of them in the number above. */
export function Month({
  done,
  open,
  sent,
  at,
  own,
}: {
  done: readonly Trade[]
  open: readonly Trade[]
  sent: number
  at: number
  own?: boolean
}) {
  const { box, size } = useSize()
  const thing = useThing()
  const hide = useHide()
  const { plus, plain } = useCents()
  const [held, setHeld] = useState<number>()
  const since = at - MONTH
  const list = useMemo(() => done.filter((x) => (x.closed ?? 0) >= since), [done, since])
  // One whose worth nobody can say now hangs nowhere.
  const stands = open.flatMap((x) => {
    const v = soFar(x, thing(x.coin).usd)
    return v === undefined ? [] : [{ x, v }]
  })
  const all = [...list, ...stands.map(({ x }) => x)]
  const { won, well, many, holds, put } = sumsOf(
    done,
    since,
    stands.map(({ v }) => v),
  )
  const hung =
    size &&
    hangThreads({
      won: list.map((x) => x.won),
      open: stands.map(({ v }) => v),
      ...{ wide: size.wide, tall: size.tall, pad: 8 },
      thick: Math.max(2, Math.min(4, 150 / (list.length || 1))),
      at: list.map((x) => ((x.closed ?? 0) - since) / MONTH),
    })
  const order = useMemo(() => [...(hung?.threads ?? [])].sort((a, b) => a.x - b.x), [hung])
  const along = useAlong({
    near: (x) => {
      const far = order.map((p) => Math.abs(p.x - x))
      const best = far.indexOf(Math.min(...far))
      return best < 0 ? undefined : best
    },
    many: order.length,
    held,
    onHeld: setHeld,
    onOpen: setHeld,
  })
  const is = held === undefined ? undefined : order[held]
  const its = is && all[is.i]
  const far = its && (its.closed === undefined ? stands[is.i - list.length]?.v : its.won)
  const v = far ?? won
  const mine = (said: string) => (own ? hide(said) : said)
  const name = its ? [tradeName(its, coinOf(thing(its.coin))), timesSaid(its)].filter(Boolean).join(', ') : ''
  const text = its
    ? its.closed === undefined
      ? t`${name}, still open`
      : t`${name}, held ${spanOf(its.closed - its.opened)}, ${dayOf(its.closed)}`
    : many
      ? t`in 30 days, won ${well} of ${many}`
      : t`so far, and nothing is finished yet`
  const from =
    its?.closed !== undefined && size
      ? 6 + (size.wide - 26) * Math.max(0, Math.min(1, (its.opened - since) / MONTH))
      : undefined
  return (
    <>
      <Big sum={mine(plus(v))} tone={v < 0 ? 'out' : undefined}>
        {text}
      </Big>
      <div
        ref={box}
        className="so-month"
        dir="ltr"
        role="slider"
        tabIndex={0}
        aria-label={t`The last 30 days, trade by trade`}
        aria-valuemin={0}
        aria-valuemax={Math.max(1, order.length - 1)}
        aria-valuenow={held ?? 0}
        aria-valuetext={its && `${name}, ${mine(plus(v))}`}
        data-held={its ? '' : undefined}
        {...along}
      >
        {hung && size && (
          <svg
            width={size.wide}
            height={size.tall}
            viewBox={`0 0 ${size.wide} ${size.tall}`}
            aria-hidden="true"
          >
            {hung.threads.map((p) => (
              <g key={p.i} data-tone={p.up ? 'up' : 'down'} data-lit={is?.i === p.i || undefined}>
                <path d={p.d} strokeWidth={hung.thick} strokeDasharray={p.open ? '.1 5' : undefined} />
                <circle cx={p.x} cy={p.y} r={hung.thick + 0.6} />
              </g>
            ))}
            <path className="so-floor" d={`M0 ${hung.zero.toFixed(1)}H${size.wide}`} />
            {from !== undefined && is && (
              <path
                className="so-held"
                d={`M${from.toFixed(1)} ${hung.zero.toFixed(1)}H${is.x.toFixed(1)}`}
              />
            )}
          </svg>
        )}
      </div>
      <p className="so-ends" dir="ltr">
        <span>{dayOf(since)}</span>
        <span>{t`Today`}</span>
      </p>
      <Facts
        all={[
          many > 0 && [own ? t`You usually hold` : t`Usually holds`, spanOf(holds)],
          many > 0 && [t`Traded`, mine(plain(Math.floor(put / 100) * 100))],
          sent > 0 && [
            t`Not counted`,
            own
              ? plural(sent, { one: '# coin you were sent', other: '# coins you were sent' })
              : plural(sent, { one: '# coin they were sent', other: '# coins they were sent' }),
          ],
        ]}
      />
    </>
  )
}
export const Facts = ({ all }: { all: readonly (readonly [string, ReactNode] | false | undefined)[] }) => (
  <dl className="so-facts">
    {all.map(
      (one) =>
        one && (
          <div key={one[0]}>
            <dt>{one[0]}</dt>
            <dd>{one[1]}</dd>
          </div>
        ),
    )}
  </dl>
)

/** Swaps of somebody whose results nobody can know: each as long as it was large, up when they bought. */
export function Swaps({
  list,
  at,
  title,
  text,
}: {
  /** The newest first. */ list: readonly Lately[]
  at: number
  title: string
  text: string
}) {
  const { box, size } = useSize()
  const thing = useThing()
  const { usd } = useCents()
  const [held, setHeld] = useState<number>()
  const order = useMemo(() => [...list].reverse(), [list])
  const hung = useMemo(() => size && hangSwaps(order.map(sizeOf), size.wide, size.tall), [order, size])
  const along = useAlong({
    near: (x) => {
      const far = (hung?.all ?? []).map((p) => Math.abs(p.x - x))
      const best = far.indexOf(Math.min(...far))
      return best < 0 ? undefined : best
    },
    many: order.length,
    held,
    onHeld: setHeld,
    onOpen: setHeld,
  })
  const s = held === undefined ? undefined : order[held]
  const says = s && (s.bought ? t`Bought ${usd(s.usd)}` : t`Sold ${usd(s.usd)}`)
  const [first, last] = [order[0], list[0]]
  return (
    <>
      <div className="so-big" data-words="">
        <b>{says ?? title}</b>
        <p>{s ? t`of ${coinOf(thing(s.coin))}, ${agoOf(s.at, at)}` : text}</p>
      </div>
      <div
        ref={box}
        className="so-month so-swung"
        dir="ltr"
        role="slider"
        tabIndex={0}
        aria-label={t`Their swaps, one after another. Bought hangs above, sold below`}
        aria-valuemin={0}
        aria-valuemax={Math.max(1, order.length - 1)}
        aria-valuenow={held ?? 0}
        aria-valuetext={says}
        data-held={s ? '' : undefined}
        {...along}
      >
        {hung && size && (
          <>
            <svg
              width={size.wide}
              height={size.tall}
              viewBox={`0 0 ${size.wide} ${size.tall}`}
              aria-hidden="true"
            >
              {hung.all.map((p) => (
                <g
                  key={p.i}
                  className="so-thread"
                  data-lit={p.i === held || undefined}
                  style={weaves(thing(order[p.i]?.coin ?? '').tint)}
                >
                  <path d={p.d} strokeWidth={2.6} />
                  {!hung.r && <circle cx={p.x} cy={p.y} r={3.6} />}
                </g>
              ))}
              <path className="so-floor" d={`M0 ${hung.zero.toFixed(1)}H${size.wide}`} />
            </svg>
            {hung.r > 0 &&
              hung.all.map((p) => {
                const [r, up] = [hung.r, p.y < hung.zero]
                const style = { left: p.x - r, top: up ? p.y - r * 2 : p.y, width: r * 2, height: r * 2 }
                return (
                  <span key={p.i} className="so-coin" data-lit={p.i === held || undefined} style={style}>
                    <ThingLogo of={thing(order[p.i]?.coin ?? '')} plain />
                  </span>
                )
              })}
          </>
        )}
      </div>
      <p className="so-ends" dir="ltr">
        <span>{first && dayOf(first.at)}</span>
        <span>{last && agoOf(last.at, at)}</span>
      </p>
    </>
  )
}
