/** Small pictures of a number: how it was before, where it stands between two others, and a hairline for each day. */
import { plural, t } from '@lingui/core/macro'
import { day, ltr, percent } from '@stillmine/core/say'
import {
  type CSSProperties,
  type KeyboardEvent,
  memo,
  type PointerEvent,
  type ReactNode,
  useMemo,
  useRef,
  useState,
} from 'react'
import { drawnDiscs, pack } from './pack.ts'

/** How far something went, with its sign and no more digits than say something. */
export const went = (by: number) => {
  const digits = Math.abs(by) < 0.0995 ? 1 : 0
  const says = percent(Math.abs(by), digits)
  return ltr(Math.abs(by) < 0.0005 ? says : `${by < 0 ? '−' : '+'}${says}`)
}

export function Box({
  name,
  is,
  under,
  onPress,
  children,
}: {
  name: string
  is?: string
  under?: string
  onPress?: () => void
  children?: ReactNode
}) {
  const inside = (
    <>
      <small>{name}</small>
      {is && <b>{is}</b>}
      {children}
      {under && <small className="fg-under">{under}</small>}
    </>
  )
  return onPress ? (
    <button type="button" className="fg-box" onClick={onPress}>
      {inside}
    </button>
  ) : (
    <div className="fg-box">{inside}</div>
  )
}

export function Bars({ of }: { of: readonly number[] }) {
  const most = Math.max(...of) || 1
  return (
    <span className="fg-bars" aria-hidden="true">
      {of.map((v, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: one for each day, and they never change places
        <i key={i} style={{ '--h': Math.max(0.05, v / most) } as CSSProperties} />
      ))}
    </span>
  )
}
/** Where it stands now, between the lowest and the highest. */
export const Between = ({
  low,
  high,
  now,
  says,
}: {
  low: number
  high: number
  now: number
  says: (n: number) => string
}) => (
  <span className="fg-between">
    <span
      style={{ '--at': Math.max(0, Math.min(1, (now - low) / (high - low || 1))) } as CSSProperties}
      aria-hidden="true"
    >
      <i />
    </span>
    <span data-long={says(low).length + says(high).length > 18 || undefined}>
      <span>{says(low)}</span>
      <span>{says(high)}</span>
    </span>
  </span>
)
export const Level = ({ part }: { part: number }) => (
  <span
    className="fg-level"
    style={{ '--at': Math.max(0.02, Math.min(1, part)) } as CSSProperties}
    aria-hidden="true"
  />
)
/** The discs of the Holders page, too small to press. */
export const Crowd = memo(
  ({ parts, w = 92, h = 34 }: { parts: readonly number[]; w?: number; h?: number }) => {
    const { discs, crowd } = useMemo(() => pack(parts, w, h, true), [parts, w, h])
    return (
      <svg className="fg-crowd" viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true">
        <path d={drawnDiscs(discs.filter((d) => !!d))} />
        <path className="fg-rest" d={drawnDiscs(crowd)} />
      </svg>
    )
  },
)

// ---- One hairline for each day ---------------------------------------------------------------------------------------------------
/** How tall the picture is, and the room its two labels need above and below. In pixels. */
const [TALL, LABEL] = [132, 20]
const DAY = 86_400_000
/** With fewer there's nothing to see. */
const FEW = 8

export interface Day {
  at: number
  by: number
  usd: number
}
/** How far each day went. The last one goes on. */
export function daysOf(
  { from, list }: { from: number; list: readonly number[] },
  usd: number,
  most: number,
): Day[] {
  const all = [...list.slice(0, -1), usd]
  return all
    .flatMap((v, i): Day[] => {
      const was = all[i - 1]
      return was ? [{ at: from * 1_000 + i * DAY, by: v / was - 1, usd: v }] : []
    })
    .slice(-most)
}

export function Days({ of, price }: { of: readonly Day[]; price: (usd: number) => string }) {
  const box = useRef<HTMLDivElement>(null)
  const [held, setHeld] = useState<number>()
  const drawn = useMemo(() => {
    const [most, least] = [Math.max(0.01, ...of.map((d) => d.by)), Math.max(0.01, ...of.map((d) => -d.by))]
    const each = (TALL - 2 * LABEL) / (most + least)
    const zero = LABEL + most * each
    const line = ({ by }: Day, i: number) => {
      const [a, b] = [zero - Math.max(by, 0) * each, zero - Math.min(by, 0) * each]
      const thin = Math.max(0, 1 - (b - a)) / 2
      return `M${i + 0.5} ${(a - thin).toFixed(1)}V${(b + thin).toFixed(1)}`
    }
    return {
      ...{ zero, line },
      up: of.map((d, i) => (d.by >= 0 ? line(d, i) : '')).join(''),
      down: of.map((d, i) => (d.by < 0 ? line(d, i) : '')).join(''),
    }
  }, [of])
  if (of.length < FEW) return null
  const best = of.reduce((a, d) => (d.by > a.by ? d : a))
  const worst = of.reduce((a, d) => (d.by < a.by ? d : a))
  const it = held === undefined ? undefined : of[held]
  const near = (e: PointerEvent) => {
    const r = (box.current as Element).getBoundingClientRect()
    setHeld(Math.max(0, Math.min(of.length - 1, Math.floor(((e.clientX - r.left) / r.width) * of.length))))
  }
  const keys = (e: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!by) return
    e.preventDefault()
    setHeld((i) => Math.max(0, Math.min(of.length - 1, (i ?? of.length) + by)))
  }
  const tag = (d: Day, low?: boolean) => (
    <span
      data-low={low || undefined}
      style={{ '--at': `${(((of.indexOf(d) + 0.5) / of.length) * 100).toFixed(1)}%` } as CSSProperties}
    >
      {went(d.by)}
    </span>
  )
  const says = it
    ? `${day(it.at)}, ${went(it.by)}, ${price(it.usd)}`
    : t`The best day was ${went(best.by)} on ${day(best.at)}, the worst ${went(worst.by)} on ${day(worst.at)}`
  const [up, down] = [of.filter((d) => d.by > 0).length, of.filter((d) => d.by < 0).length]
  return (
    <div className="fg-days" data-held={it ? '' : undefined}>
      <p aria-hidden="true">
        <span>{it ? day(it.at, 'short') : plural(of.length, { one: '# day', other: '# days' })}</span>
        {it ? (
          <span>
            <b data-way={it.by < 0 ? 'down' : 'up'}>{went(it.by)}</b> {price(it.usd)}
          </span>
        ) : (
          <span>{t`${up} up, ${down} down`}</span>
        )}
      </p>
      <div
        ref={box}
        dir="ltr"
        role="slider"
        tabIndex={0}
        aria-label={t`How far it went each day`}
        aria-valuemin={0}
        aria-valuemax={of.length - 1}
        aria-valuenow={held ?? of.length - 1}
        aria-valuetext={says}
        onPointerDown={near}
        onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons) && near(e)}
        onPointerUp={(e) => e.pointerType !== 'mouse' && setHeld(undefined)}
        onPointerLeave={() => setHeld(undefined)}
        onPointerCancel={() => setHeld(undefined)}
        onKeyDown={keys}
        onBlur={() => setHeld(undefined)}
      >
        <svg viewBox={`0 0 ${of.length} ${TALL}`} preserveAspectRatio="none" aria-hidden="true">
          <path className="fg-zero" d={`M0 ${drawn.zero.toFixed(1)}H${of.length}`} />
          <g style={{ transformOrigin: `0 ${drawn.zero.toFixed(1)}px` }}>
            <path d={drawn.up} />
            <path className="fg-down" d={drawn.down} />
          </g>
          {it && held !== undefined && <path className="fg-at" d={drawn.line(it, held)} />}
        </svg>
        {tag(best)}
        {tag(worst, true)}
      </div>
    </div>
  )
}
