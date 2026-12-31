/** How far this coin really goes in a day, both ways, against the line where a trade this many times would have ended. */
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import type { Candle } from '@stillmine/core/market/facts'
import { day, ltr } from '@stillmine/core/say'
import type { By } from '@stillmine/core/trade/check'
import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useCandles } from '../market/asks.ts'
import { went } from '../market/figures.tsx'
import { endsAway } from './sums.ts'
import { farOf } from './words.ts'

/** How tall the picture is, and how much of it is left free. In pixels. */
const [TALL, FREE] = [132, 6]
/** With fewer days there's nothing to see. */
const FEW = 8
const GLIDES = 420
export const CHIPS = [2, 3, 5, 10] as const

interface Day {
  at: number
  up: number
  down: number
}
/** From the end of the day before to that day's highest and lowest. The last one goes on. */
function daysOf(list: readonly Candle[], usd: number, most: number): Day[] {
  return list
    .flatMap(([at, , high, low], i): Day[] => {
      const was = list[i - 1]?.[4]
      if (!was) return []
      const [top, foot] = i === list.length - 1 ? [Math.max(high, usd), Math.min(low, usd)] : [high, low]
      return [{ at: at * 1_000, up: top / was - 1, down: foot / was - 1 }]
    })
    .slice(-most)
}

const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
/** Goes to a new number instead of jumping there. */
function useGlide(to: number) {
  const [now, setNow] = useState(to)
  const is = useRef(to)
  useEffect(() => {
    const from = is.current
    if (from === to) return
    const began = performance.now()
    let id = 0
    const step = () => {
      const part = calm() ? 1 : Math.max(0, Math.min(1, (performance.now() - began) / GLIDES))
      is.current = from + (to - from) * (1 - (1 - part) ** 3)
      setNow(is.current)
      if (part < 1) id = requestAnimationFrame(step)
    }
    id = requestAnimationFrame(step)
    return () => cancelAnimationFrame(id)
  }, [to])
  return now
}

export function Days({
  id,
  name,
  usd,
  by,
  most,
  times,
  wide,
  onTimes,
}: {
  id: string
  name: string
  usd: number
  by: By
  /** As many times as this coin can be had here. */
  most: number
  times: number
  wide: boolean
  onTimes: (times: number) => void
}) {
  const { list, failed } = useCandles(id, 1440)
  const days = useMemo(() => (list ? daysOf(list, usd, wide ? 365 : 120) : []), [list, usd, wide])
  const chips = CHIPS.filter((n) => n <= most)
  const away = endsAway(by, true, times) ?? 1
  const far = farOf(away)
  if (failed || (list && days.length < FEW)) return null
  return (
    <section>
      <div className="lv-look">
        <fieldset aria-label={t`How many times`}>
          {chips.map((n) => (
            <button key={n} type="button" aria-pressed={n === times} onClick={() => onTimes(n)}>
              {ltr(`${n}×`)}
            </button>
          ))}
        </fieldset>
        <b>
          {chips.some((n) => n === times) ? t`ends ${far} away` : t`${ltr(`${times}×`)} ends ${far} away`}
        </b>
      </div>
      {days.length ? (
        <Lines {...{ days, away, far, name }} />
      ) : (
        <div className="lv-days" aria-hidden="true" />
      )}
    </section>
  )
}

function Lines({ days, away, far, name }: { days: readonly Day[]; away: number; far: string; name: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [held, setHeld] = useState<number>()
  const now = useGlide(away)
  const [high, low] = useMemo(
    () => [Math.max(0.01, ...days.map((d) => d.up)), Math.max(0.01, ...days.map((d) => -d.down))],
    [days],
  )
  const { quiet, hot, lines, zero, draw } = useMemo(() => {
    const [hi, lo] = [Math.max(high, now * 1.08), Math.max(low, now * 1.08)]
    const each = (TALL - FREE) / (hi + lo)
    const zero = FREE / 2 + hi * each
    const draw = (d: Day, i: number) => {
      const [a, b] = [zero - Math.max(d.up, 0) * each, zero - Math.min(d.down, 0) * each]
      const [top, foot] = b - a < 1 ? [a - 0.5, b + 0.5] : [a, b]
      return `M${i + 0.5} ${top.toFixed(1)}V${foot.toFixed(1)}`
    }
    let [quiet, hot] = ['', '']
    days.forEach((d, i) => {
      if (d.down <= -now || d.up >= now) hot += draw(d, i)
      else quiet += draw(d, i)
    })
    return { quiet, hot, lines: [zero - now * each, zero + now * each], zero, draw }
  }, [days, high, low, now])
  const [fell, rose] = [days.filter((d) => d.down <= -away).length, days.filter((d) => d.up >= away).length]
  const it = held === undefined ? undefined : days[held]
  const near = (e: PointerEvent) => {
    const at = box.current?.getBoundingClientRect()
    if (at?.width)
      setHeld(
        Math.max(0, Math.min(days.length - 1, Math.floor(((e.clientX - at.left) / at.width) * days.length))),
      )
  }
  const lets = () => setHeld(undefined)
  return (
    <>
      <div
        ref={box}
        className="lv-days"
        data-held={it ? '' : undefined}
        dir="ltr"
        role="slider"
        tabIndex={0}
        aria-label={t`${days.length} days`}
        aria-valuemin={0}
        aria-valuemax={days.length - 1}
        aria-valuenow={held ?? days.length - 1}
        aria-valuetext={it && t`${day(it.at, 'short')}: from ${went(it.down)} to ${went(it.up)}`}
        onPointerDown={near}
        onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons) && near(e)}
        onPointerUp={(e) => e.pointerType !== 'mouse' && lets()}
        onPointerLeave={lets}
        onPointerCancel={lets}
        onBlur={lets}
        onKeyDown={(e: KeyboardEvent) => {
          const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
          if (!by) return
          e.preventDefault()
          setHeld((is) => Math.max(0, Math.min(days.length - 1, (is ?? days.length) + by)))
        }}
      >
        <svg viewBox={`0 0 ${days.length} ${TALL}`} preserveAspectRatio="none" aria-hidden="true">
          <path className="lv-zero" d={`M0 ${zero.toFixed(1)}H${days.length}`} />
          <path className="lv-quiet" d={quiet || 'M0 0'} />
          <path className="lv-hot" d={hot || 'M0 0'} />
          {it && held !== undefined && <path className="lv-one" d={draw(it, held)} />}
        </svg>
        {lines.map((y, k) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: always the same two
          <i key={k} style={{ '--y': `${y.toFixed(1)}px` } as CSSProperties} />
        ))}
      </div>
      <p className="lv-said">
        {it ? (
          <Trans>
            <b>{day(it.at, 'short')}</b> it went from {went(it.down)} to {went(it.up)}.
          </Trans>
        ) : fell && rose ? (
          <Trans>
            In {days.length} days {name} fell {far} in a single day <b>{often(fell)}</b>, and rose that far{' '}
            <b>{often(rose)}</b>.
          </Trans>
        ) : fell ? (
          <Trans>
            In {days.length} days {name} fell {far} in a single day <b>{often(fell)}</b>. It never rose that
            far.
          </Trans>
        ) : rose ? (
          <Trans>
            In {days.length} days {name} rose {far} in a single day <b>{often(rose)}</b>. It never fell that
            far.
          </Trans>
        ) : (
          <Trans>
            In {days.length} days {name} never moved {far} in a single day.
          </Trans>
        )}
      </p>
    </>
  )
}
const often = (n: number) =>
  n === 1
    ? t({ message: 'once', context: 'How often something happened: once, twice' })
    : n === 2
      ? t({ message: 'twice', context: 'How often something happened: once, twice' })
      : plural(n, { one: '# time', other: '# times' })
