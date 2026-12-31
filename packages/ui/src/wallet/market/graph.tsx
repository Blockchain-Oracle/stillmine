/**
 * What something cost, now and before: the price in large digits, how far it went in the time they chose, and the graph
 * under it. A line is the picture of a time, candles are for whoever trades. One press turns the one into the other.
 */
import { t } from '@lingui/core/macro'
import {
  type Candle,
  LONG,
  PERIODS,
  type Period,
  STEP_OF,
  STEPS,
  type Step,
} from '@stillmine/core/market/facts'
import { type Bar, barsOf, type Point, pointsOf } from '@stillmine/core/market/look'
import { placesOf } from '@stillmine/core/prefs'
import { SPANS } from '@stillmine/core/read/price'
import { ltr, percent } from '@stillmine/core/say'
import { type CSSProperties, memo, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { useAround } from '../../data.tsx'
import { useAroundWallet, useMoney, useWallet } from '../bindings.tsx'
import { useChart } from '../coin-asks.ts'
import { Digits } from '../digits.tsx'
import { useKept } from '../frame.tsx'
import { Again } from '../pieces.tsx'
import { type Aiming, NO_AIM, NO_PINS, type Pinning } from './aim.ts'
import { useCandles } from './asks.ts'
import { HUES, isStrip, type Pull, type Ring, type Seen, STUDIES, type Study } from './drawing.ts'
import { Plot, type Shown } from './plot.tsx'
import { momentOf, timeOf } from './when.ts'
import './graph.css'

const [MINUTE, HOUR, DAY] = [60_000, 3_600_000, 86_400_000]
const STEP_NAMES: Record<Step, string> = {
  ...{ 1: '1m', 5: '5m', 15: '15m', 60: '1h', 240: '4h', 1440: '1d', 10080: '1w' },
}
/** The time a line looks back on that's nearest to candles of this length. */
const PERIOD_OF: Record<Step, Period> = {
  ...{ 1: '1H', 5: '1D', 15: '1D', 60: '1W', 240: '1M', 1440: '1Y', 10080: '1Y' },
}
/** Said after how far it went, and in its place when it stood still. */
const WENT: Record<Period, () => [after: string, still: string]> = {
  '1H': () => [t`in an hour`, t`No change in an hour`],
  '1D': () => [t`today`, t`No change today`],
  '1W': () => [t`in a week`, t`No change in a week`],
  '1M': () => [t`in a month`, t`No change in a month`],
  '1Y': () => [t`in a year`, t`No change in a year`],
}
const NAMES: Record<Study, () => string> = {
  ma: () => 'MA',
  bol: () => 'BOL',
  rsi: () => 'RSI',
  vol: () => t`Volume`,
  macd: () => 'MACD',
}
/** Less than this, as a part of one, and nobody would call it a change. */
const STILL = 0.00005
/** Longer than this many characters, and the price is written smaller. */
const LONG_PRICE = 7
/** Most strips under the candles. A third one would leave no room for them. */
const STRIPS = 2

export interface GraphOf {
  id: string
  name: string
  /** Dollars, now and a day ago. */
  usd: number
  day: number | undefined
  /** The last day, an hour apart: there at once, until the real ones come. */
  first: readonly number[]
  /** Only traded on Stellar, where one trade alone can go wild. */
  calm: boolean
  /** Money that's meant to stand still. */
  steady: boolean
  dots: readonly (Shown & { says: string })[]
  /** Its logo, faintly behind. */
  ghost: ReactNode
  /** Nobody makes a price for it, so there's only the one it had. */
  never?: string | undefined
  start?: 'line' | 'bars'
  /** It isn't on our list, so nobody keeps its candles. Its line is asked of Stellar, on their own network. */
  plain?: boolean
  /** Its day and nothing to choose: beside a list. */
  only?: boolean
  /** It opens on this one, until they pick another. */
  opens?: Period
  /** What picks how far back stands under it. Over it, otherwise. */
  under?: boolean
  /** The prices they wait for, in dollars, and what a press on one does. */
  rings?: readonly Ring[]
  onRing?: (id: string) => void
  /** The one they're choosing, in the money they chose. */
  aim?: Aiming
  /** The prices of a trade of theirs, in the same money, and what pulling one of them does. */
  pins?: Pinning
  onPin?: (to: Pull) => void
  /** How far a price they have to judge is away, as a part of today's. For as long as it's there, more of the past is. */
  away?: number | undefined
}

/** A price this far away, as a part of today's, needs candles at least this long. */
const FAR: [part: number, step: Step][] = [
  [0.2, 1440],
  [0.07, 240],
  [0.012, 60],
]
const looksBack = (step: Step, now: Period): Period => {
  const least = step >= 240 ? '1M' : '1W'
  return PERIODS.indexOf(now) < PERIODS.indexOf(least) ? least : now
}

const Drawn = memo(Plot)

const nothing = () => ''
const never = () => {}
/** The same place before there's anything to draw: still water, so the line rises out of it. */
export const Still = ({ label }: { label: string }) => (
  <div className="gr">
    <div className="gr-says">
      <p className="gr-price">
        <span className="ghost" />
      </p>
      <div className="gr-went" />
    </div>
    <div className="gr-pick">
      <div className="gr-times" />
    </div>
    <div className="gr-over">
      <Drawn
        {...{ kind: 'line', line: undefined, bars: undefined, waits: true, steady: false, label }}
        {...{
          studies: NO,
          dots: NO,
          rings: NO,
          aim: NO_AIM,
          pins: NO_PINS,
          onPin: never,
          tag: null,
          says: '',
          onRing: never,
        }}
        {...{ price: nothing, bare: nothing, moment: nothing, time: nothing, onSeen: never, onOlder: never }}
      />
    </div>
  </div>
)
const NO: never[] = []

/** A line, or candles. */
export const Looks = ({ is, onPick }: { is: 'line' | 'bars'; onPick: (to: 'line' | 'bars') => void }) => (
  <div className="gr-look" role="radiogroup" aria-label={t`Line or candles`} data-on={is}>
    <i />
    {(['line', 'bars'] as const).map((k) => (
      // biome-ignore lint/a11y/useSemanticElements: a pill slides under them, and the phone's app draws them too
      <button
        key={k}
        type="button"
        role="radio"
        aria-checked={k === is}
        aria-label={k === 'line' ? t`Line` : t`Candles`}
        onClick={() => onPick(k)}
      >
        {k === 'line' ? LINE : CANDLES}
      </button>
    ))}
  </div>
)

export function Graph(p: GraphOf) {
  const { id, usd, first, calm, steady, dots, rings: waiting = NO, aim = NO_AIM, onRing = never } = p
  const { pins = NO_PINS, onPin = never } = p
  const { rate, written, bare } = useMoney()
  const { online, now } = useAround()
  const { wallet } = useAroundWallet()
  const { prefs } = useWallet()
  const [look, setKind] = useKept<'line' | 'bars'>('look', p.start ?? 'line')
  const kind = p.plain || p.only ? 'line' : look
  const [picked, setPeriod] = useKept<Period>('span', p.opens ?? '1D')
  const period = p.only ? '1D' : picked
  const [step, setStep] = useKept<Step>('step', 15)
  const studies = useMemo(
    () => STUDIES.filter((s) => (prefs.studies ?? ['vol']).includes(s)),
    [prefs.studies],
  )
  const [seen, setSeen] = useState<Seen>()
  // To judge a price that's far away they need days, not minutes. Afterwards it's as it was, unless they chose another.
  const stood = useRef<{ step: Step; period: Period; to: Step; back: Period }>(undefined)
  const judges = p.away !== undefined
  // biome-ignore lint/correctness/useExhaustiveDependencies: when they begin to choose, and when they've chosen
  useEffect(() => {
    const was = stood.current
    if (judges && !was) {
      const least = FAR.find(([part]) => (p.away ?? 0) > part)?.[1] ?? 15
      const [to, back] = [Math.max(least, step) as Step, looksBack(least, period)]
      stood.current = { step, period, to, back }
      setStep(to)
      setPeriod(back)
    } else if (!judges && was) {
      stood.current = undefined
      if (step === was.to) setStep(was.step)
      if (period === was.back) setPeriod(was.period)
    }
  }, [judges])
  const at = kind === 'line' ? STEP_OF[period] : step
  const kept = useCandles(id, at, !p.plain)
  const { list, older, before } = kept
  const chart = useChart(id, period === '1H' ? '1D' : period, !!p.plain)
  const { failed, busy, again } = p.plain
    ? {
        failed: chart.isError && !chart.data,
        busy: chart.isFetching,
        again: () => void chart.refetch(),
      }
    : kept
  const costs = usd * rate
  const minute = Math.floor(now / MINUTE)

  // The other times are fetched behind this one, so the next press has its line at once.
  const there = !!list
  useEffect(() => {
    if (!there) return
    const id = setTimeout(() => before(PERIODS.map((p) => STEP_OF[p])), 900)
    return () => clearTimeout(id)
  }, [there, before])

  const bars = useMemo(() => {
    if (!list) return undefined
    const theirs = rate === 1 ? list : list.map((c) => inMoney(c, rate))
    return { list: barsOf(theirs, at, { now: minute * MINUTE + MINUTE, usd: costs, calm }), step: at }
  }, [list, at, minute, costs, calm, rate])
  const line = useMemo((): { points: Point[]; of: string } | undefined => {
    if (p.plain)
      return chart.data && chart.data.length > 1
        ? { points: chart.data.map(([at, v]): Point => [at, v * rate]), of: `${id} ${period}` }
        : undefined
    if (bars && bars.list.length > 1)
      return { points: pointsOf(bars.list.slice(-LONG[period]), at, costs), of: `${id} ${period}` }
    // The small line from the list they came from is there already. It bends into the real one.
    if (list || period !== '1D' || first.length < 2) return undefined
    const end = minute * MINUTE
    const small = first.map((v, i): Point => [end - (first.length - i) * HOUR, v * rate])
    return { points: [...small, [end, costs]], of: `${id} small` }
  }, [bars, list, period, at, costs, first, id, minute, rate, p.plain, chart.data])

  const quiet = p.plain ? !!chart.data && !line : !!list && (bars?.list.length ?? 0) < 2
  const held = seen !== undefined
  const day = p.day && p.day * rate
  const start = line?.points[0]?.[1]
  const from = (kind === 'bars' || (period === '1D' && !held) ? day : undefined) ?? start ?? day
  const then = seen?.usd ?? costs
  const by = from ? then - from : 0
  const part = from ? by / from : 0
  const [after, still] = WENT[kind === 'bars' ? '1D' : period]()
  const when = seen && momentOf(seen.at, at)
  const says = written(then)
  const dot = dots.find((d) => d.id === seen?.dot)
  const signs = useMemo(() => [...says.replace(MARKS, '')].map((is) => ({ is })), [says])
  // A crumb's change in money would be a row of zeros.
  const far = `${ltr(sign(by, written(Math.abs(by), Math.max(2, placesOf(then)))))} ${ltr(`(${sign(by, percent(Math.abs(part), 2))})`)}`
  const change = then < 0.01 ? ltr(sign(by, percent(Math.abs(part), 2))) : far
  const same = Math.abs(part) < STILL

  const pick = (to: 'line' | 'bars') => {
    if (to === kind) return
    if (to === 'bars') setStep(STEP_OF[period])
    else setPeriod(PERIOD_OF[step])
    setKind(to)
    setSeen(undefined)
  }
  const study = (s: Study) => {
    const on = studies.includes(s) ? studies.filter((x) => x !== s) : [...studies, s]
    const strips = on.filter(isStrip)
    void wallet.prefer({ studies: strips.length > STRIPS ? on.filter((x) => x !== strips[0]) : on })
  }
  const rings = useMemo(() => waiting.map((r) => ({ ...r, usd: r.usd * rate })), [waiting, rate])
  const last = bars?.list.at(-1)?.close ?? costs
  const tag = useMemo(
    () => <Digits signs={[...bare(last).replace(MARKS, '')].map((is) => ({ is }))} />,
    [last, bare],
  )
  const behind = useMemo(
    () => (
      <span className="gr-ghost" aria-hidden="true">
        {p.ghost}
      </span>
    ),
    [p.ghost],
  )
  /** When somebody last did trade it, where that was a while ago. */
  const since = calm && kind === 'line' && period === '1D' ? lastTrade(bars?.list) : undefined

  const periods = !p.never && !p.only && (
    <div className="gr-pick" dir="ltr">
      <div className="gr-times">
        <Times
          label={t`How far back`}
          all={p.plain ? SPANS : PERIODS}
          is={period}
          on={kind === 'line'}
          side="left"
          onPick={(p) => [setPeriod(p), setSeen(undefined)]}
        />
        <Times
          label={t`Length of a candle`}
          all={STEPS}
          is={step}
          on={kind === 'bars'}
          side="right"
          names={STEP_NAMES}
          onPick={(s) => [setStep(s), setSeen(undefined)]}
        />
      </div>
      {!p.plain && <Looks is={kind} onPick={pick} />}
    </div>
  )
  return (
    <div className="gr" data-kind={kind} data-holds={seen?.bar ? '' : undefined}>
      <div className="gr-says">
        <p className="gr-price" data-long={says.length > LONG_PRICE || undefined}>
          <span className="sr-only">{says}</span>
          <Digits signs={signs} still={held} />
        </p>
        <div className="gr-went">
          <p>
            {p.never ? (
              <span>{p.never}</span>
            ) : dot ? (
              <b>{dot.says}</b>
            ) : same ? (
              <span>{when ?? still}</span>
            ) : (
              <>
                <b data-way={by < 0 ? 'down' : 'up'}>{change}</b> <span>{when ?? after}</span>
              </>
            )}
          </p>
          {seen?.bar && <Ends of={seen.bar} {...{ bare, written }} />}
        </div>
      </div>
      {!p.under && periods}
      <div className="gr-over">
        <Drawn
          {...{ kind, line, bars, steady, studies, dots, rings, aim, pins, onPin, tag, onRing }}
          waits={!list && !chart.data && !failed && online}
          label={t`Price of ${p.name} over time`}
          says={[says, when ?? (same ? still : `${change} ${after}`)].join(', ')}
          price={written}
          bare={bare}
          moment={momentOf}
          time={timeOf}
          onSeen={setSeen}
          onOlder={older}
        >
          {behind}
        </Drawn>
        <div className="gr-studies" inert={kind === 'line'}>
          {(p.only ? [] : STUDIES).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={studies.includes(s)}
              style={{ ...(s in HUES && { '--of': HUES[s as keyof typeof HUES] }) } as CSSProperties}
              onClick={() => study(s)}
            >
              {NAMES[s]()}
            </button>
          ))}
        </div>
        {!p.never && quiet && <p className="gr-none">{t`Nobody has traded this yet.`}</p>}
      </div>
      {p.under && periods}
      {failed && online ? (
        <Again busy={busy} onClick={again}>{t`Couldn’t load older prices.`}</Again>
      ) : (
        (!online || since) && (
          <p className="gr-note" role="status">
            {since
              ? t`No trades since ${momentOf(since, 15)}.`
              : t`You’re offline. These are the last prices we got.`}
          </p>
        )
      )}
    </div>
  )
}

/** Everything that's only there to say which way a number runs. */
const MARKS = /[\u200e\u200f\u061c\u2066-\u2069]/g
const sign = (by: number, says: string) => `${by < 0 ? '−' : '+'}${says}`
const inMoney = ([at, o, h, l, c, v]: Candle, rate: number): Candle => [
  ...([at, o * rate, h * rate, l * rate, c * rate, v * rate] as const),
]
/** Longer ago than this, and it's worth saying. */
const QUIET = 4 * HOUR
function lastTrade(bars: readonly Bar[] | undefined) {
  const last = bars?.findLast((b) => b.volume)?.at
  return last && Date.now() - last > QUIET && Date.now() - last < 30 * DAY ? last : undefined
}

/** Where a candle began and ended, and how far it went. */
function Ends({
  of: b,
  bare,
  written,
}: {
  of: Bar
  bare: (n: number, digits?: number) => string
  written: (n: number) => string
}) {
  if (!b.volume) return <p className="gr-ends">{t`No trades then. The last was at ${written(b.close)}`}</p>
  const digits = placesOf(b.close)
  const all: [string, number][] = [
    [t({ message: 'O', context: 'The price a candle opened at, one letter' }), b.open],
    [t({ message: 'H', context: 'The highest price of a candle, one letter' }), b.high],
    [t({ message: 'L', context: 'The lowest price of a candle, one letter' }), b.low],
    [t({ message: 'C', context: 'The price a candle closed at, one letter' }), b.close],
  ]
  return (
    <p className="gr-ends">
      {all.map(([name, n]) => (
        <span key={name}>
          {name}
          <b>{bare(n, digits)}</b>
        </span>
      ))}
    </p>
  )
}

/** One of a few, with a pill that slides under it. */
function Times<T extends string | number>({
  label,
  all,
  is,
  on,
  side,
  names,
  onPick,
}: {
  label: string
  all: readonly T[]
  is: T
  on: boolean
  side: 'left' | 'right'
  names?: Record<T, string>
  onPick: (to: T) => void
}) {
  return (
    <div
      className="gr-set"
      role="radiogroup"
      aria-label={label}
      data-side={side}
      data-off={!on || undefined}
      inert={!on}
      style={{ '--n': all.length, '--now': Math.max(0, all.indexOf(is)) } as CSSProperties}
    >
      <i />
      {all.map((x) => (
        // biome-ignore lint/a11y/useSemanticElements: as above
        <button key={x} type="button" role="radio" aria-checked={x === is} onClick={() => onPick(x)}>
          {names?.[x] ?? x}
        </button>
      ))}
    </div>
  )
}

const drawn = {
  width: 22,
  height: 22,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
}
const round = { strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const LINE = (
  <svg {...drawn} {...round} aria-hidden="true">
    <path d="M3 16.5c3.5 0 4-7 7.5-7s3.500 4.500 6 4.500S20 9 21 7" />
  </svg>
)
const CANDLES = (
  <svg {...drawn} {...round} aria-hidden="true">
    <path d="M7.500 4v3m0 8v4m9-15v4m0 7v3" />
    <rect x="5" y="7" width="5" height="8" rx="1.300" />
    <rect x="14" y="8" width="5" height="7" rx="1.300" />
  </svg>
)
