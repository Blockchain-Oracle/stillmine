/** The last hour on Stellar: everybody who bought hangs above the line, and who sold below it. Under it, one by one. */
import { plural, t } from '@lingui/core/macro'
import { locale } from '@stillmine/core/say'
import { LIVE_FROM } from '@stillmine/core/social'
import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Up } from '../../icons/bold.tsx'
import { Onward } from '../../icons/bold-market.tsx'
import { Button } from '../../parts.tsx'
import { useWhole } from '../amount/rows.tsx'
import { Face } from '../face.tsx'
import { useKept, useWide } from '../frame.tsx'
import { weaves } from '../market/tint.ts'
import { ThingLogo } from '../thing.tsx'
import { useLive, useThing } from './asks.ts'
import { HOUR, type Hour, hangHour, type Place, threadTo } from './hang.ts'
import { Sift, type Sifted } from './sift.tsx'
import {
  agoOf,
  calledOf,
  coinOf,
  Ghosts,
  None,
  type Opens,
  Part,
  type Stands,
  SwapRow,
  spanOf,
  useCents,
} from './words.tsx'

/** Most faces on the line, on a phone and on a computer, and rows under it. */
const [FACES, FACES_WIDE, ROWS] = [17, 30, 24]
/** Nobody for this long, and it's quiet. In seconds. */
const QUIET = 20 * 60
/** With fewer rows than this the list goes on with what was left out. */
const FEW = 5
/** This far to the side, and a finger goes along the line. Less, and it was a press. In pixels. */
const DRAGS = 7
/** How many coins there are to choose from. */
const COINS = 6

export function Live({ now, onOpen }: { now?: Stands | undefined; onOpen: Opens }) {
  const [is, setIs] = useKept<Sifted>('sift', {})
  const { list, at, late, renews, failed, again } = useLive()
  const [held, setHeld] = useState<string>()
  /** The newest one they've let into the list. */
  const [top, setTop] = useState<string>()
  const { from = LIVE_FROM[0], coin } = is
  const fits = useMemo(
    () => list?.filter((s) => s.usd >= from && (!coin || s.coin === coin)),
    [list, from, coin],
  )
  const newest = list?.[0]?.id
  useEffect(() => {
    if (newest) setTop((was) => was ?? newest)
  }, [newest])
  const coins = useMemo(() => {
    const sums = new Map<string, number>()
    for (const s of list ?? []) sums.set(s.coin, (sums.get(s.coin) ?? 0) + 1)
    return [...sums]
      .sort((a, b) => b[1] - a[1])
      .slice(0, COINS)
      .map(([c]) => c)
  }, [list])
  const thing = useThing()
  const { usd } = useCents()
  const whole = useWhole()

  if (failed)
    return (
      <None title={t`Couldn’t read the last hour`} text={t`Nothing is wrong with your money.`}>
        <Button quiet onClick={again}>{t`Try again`}</Button>
      </None>
    )
  const hour = fits?.filter((s) => s.at > at - HOUR)
  const it = hour?.find((s) => s.id === held)
  const last = fits?.[0]
  const calm = last ? at - last.at : HOUR
  const bought = hour?.filter((s) => s.bought).length ?? 0
  const sold = (hour?.length ?? 0) - bought
  const clock = new Intl.DateTimeFormat(locale(), { hour: '2-digit', minute: '2-digit' }).format(at * 1_000)
  const says = it
    ? {
        title: calledOf(it.who),
        text: it.bought
          ? t`bought ${usd(it.usd)} of ${coinOf(thing(it.coin))}, ${agoOf(it.at, at)}`
          : t`sold ${usd(it.usd)} of ${coinOf(thing(it.coin))}, ${agoOf(it.at, at)}`,
      }
    : !hour || renews
      ? { title: t`The last hour on Stellar`, text: t`Getting everybody’s trades` }
      : late
        ? { title: t`${bought} bought, ${sold} sold`, text: t`No connection. This was at ${clock}` }
        : !hour.length || calm > QUIET
          ? {
              title: last ? t`Quiet for ${spanOf(calm)}` : t`Quiet`,
              text: !last
                ? t`Nothing like that in the last hour`
                : last.bought
                  ? t`The last one bought ${usd(last.usd)} of ${coinOf(thing(last.coin))}`
                  : t`The last one sold ${usd(last.usd)} of ${coinOf(thing(last.coin))}`,
            }
          : {
              title: t`${bought} bought, ${sold} sold`,
              text: coin
                ? t`${coinOf(thing(coin))}, in the last hour, from ${whole(from)} up`
                : t`in the last hour, from ${whole(from)} up`,
            }
  const first = Math.max(0, list?.findIndex((s) => s.id === top) ?? 0)
  const waits = list?.slice(0, first).filter((s) => fits?.includes(s)).length ?? 0
  const rows = fits?.slice(waits, waits + ROWS)
  const rest = rows && rows.length < FEW ? list?.filter((s) => !rows.includes(s)).slice(0, 8) : undefined
  return (
    <>
      <section className="so-hour">
        <button
          type="button"
          className="so-says"
          disabled={!it}
          onClick={() => it && onOpen({ k: 'swap', who: it.who, id: it.id })}
        >
          <b>
            {says.title}
            {it && <Onward size={17} />}
          </b>
          <small>{says.text}</small>
        </button>
        <Sift live {...{ is, coins }} onIs={(to) => [setIs(to), setHeld(undefined)]} />
        <Line
          key={`${from}${coin}`}
          {...{ at, held }}
          list={hour}
          onHeld={setHeld}
          onOpen={(id) => {
            const s = hour?.find((x) => x.id === id)
            if (s) onOpen({ k: 'swap', who: s.who, id })
          }}
        />
        <p className="so-ends" dir="ltr">
          <span>{t`An hour ago`}</span>
          <span>{t`Now`}</span>
        </p>
      </section>
      <section className="so-list">
        {waits > 0 && (
          <button type="button" className="so-new" onClick={() => setTop(newest)}>
            <Up size={15} />
            {plural(waits, { one: '# new', other: '# new' })}
          </button>
        )}
        {!rows ? (
          <Ghosts many={6} label={t`Getting everybody’s trades`} />
        ) : rows.length ? (
          rows.map((s) => <SwapRow key={s.id} of={s} {...{ at, now, onOpen }} />)
        ) : (
          <p className="so-soft">{t`Nobody did that in the last hour.`}</p>
        )}
        {!!rest?.length && (
          <Part title={t`Everything else`}>
            {rest.map((s) => (
              <SwapRow key={s.id} of={s} {...{ at, now, onOpen }} />
            ))}
          </Part>
        )}
        {rows && (
          <p className="so-foot">{t`Swaps from ${whole(from)} up on Stellar’s Mainnet. Robots are left out.`}</p>
        )}
      </section>
    </>
  )
}

/** The size of something, as soon as it's known and whenever it changes. */
export function useSize() {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ wide: number; tall: number }>()
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const read = () => {
      const [wide, tall] = [el.clientWidth, el.clientHeight]
      if (wide && tall) setSize((was) => (was?.wide === wide && was.tall === tall ? was : { wide, tall }))
    }
    read()
    const watch = new ResizeObserver(read)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  return { box, size }
}
/** What a finger, a mouse or the arrow keys do along a line of things: hold one, and open it with a press. */
export function useAlong(p: {
  /** Which one is nearest to there. */
  near: (x: number, y: number) => number | undefined
  many: number
  held: number | undefined
  onHeld: (i: number | undefined) => void
  onOpen: (i: number) => void
}) {
  const finger = useRef<{ x: number; along?: boolean }>(undefined)
  const at = (e: PointerEvent) => {
    const { left, top } = e.currentTarget.getBoundingClientRect()
    return p.near(e.clientX - left, e.clientY - top)
  }
  const hold = (i: number | undefined) => {
    if (i === p.held) return
    if (i !== undefined && finger.current?.along) navigator.vibrate?.(5)
    p.onHeld(i)
  }
  return {
    onPointerDown: (e: PointerEvent) => {
      finger.current = { x: e.clientX }
    },
    onPointerMove: (e: PointerEvent) => {
      const f = finger.current
      if (e.pointerType === 'mouse' && !f) return hold(at(e))
      if (!f || (!f.along && Math.abs(e.clientX - f.x) < DRAGS)) return
      if (!f.along) e.currentTarget.setPointerCapture(e.pointerId)
      f.along = true
      hold(at(e))
    },
    onPointerUp: (e: PointerEvent) => {
      const f = finger.current
      finger.current = undefined
      if (!f) return
      // A finger that went along was looking.
      if (f.along) return hold(undefined)
      const i = at(e)
      if (i !== undefined) p.onOpen(i)
    },
    onPointerCancel: () => {
      finger.current = undefined
      hold(undefined)
    },
    onPointerLeave: (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && !finger.current) hold(undefined)
    },
    onKeyDown: (e: KeyboardEvent) => {
      const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
      if (by && p.many) {
        e.preventDefault()
        hold(Math.max(0, Math.min(p.many - 1, (p.held ?? (by > 0 ? -1 : p.many)) + by)))
      }
      if (e.key === 'Enter' && p.held !== undefined) p.onOpen(p.held)
      if (e.key === 'Escape') hold(undefined)
    },
    onBlur: () => hold(undefined),
  }
}

/** A press this near to a face means that one. In pixels. */
const NEAR = 30
/** Every so many pixels a grey one stands there, while the real ones are on their way. */
const BONES = [44, 78, 60, 96, 52, 88, 66, 102, 58, 74]

function Line({
  list,
  at,
  held,
  onHeld,
  onOpen,
}: {
  list: ReturnType<typeof useLive>['list']
  at: number
  held: string | undefined
  onHeld: (id: string | undefined) => void
  onOpen: (id: string) => void
}) {
  const wide = useWide()
  const { box, size } = useSize()
  const thing = useThing()
  const { usd } = useCents()
  // Where each one hung before. Another width, and all of them look for a place again.
  const kept = useRef<{ of?: string; places: Map<string, Place>; zero?: number }>({ places: new Map() })
  const hour = useMemo((): Hour | undefined => {
    if (!size || !list) return undefined
    const of = `${size.wide} ${size.tall}`
    if (kept.current.of !== of) kept.current = { of, places: new Map() }
    const { places, zero } = kept.current
    const is = hangHour({ list, ...size, now: at, most: wide ? FACES_WIDE : FACES, kept: places, zero })
    if (list.length) kept.current.zero = is.zero
    return is
  }, [size, list, at, wide])
  const all = hour?.all ?? []
  const place = all.findIndex((p) => p.of.id === held)
  const along = useAlong({
    near: (x, y) => {
      if (!hour) return undefined
      const far = all.map((p) => {
        const middle = hour.zero + (p.up ? -1 : 1) * (p.long + p.r)
        // On its thread counts too, only not as much as on its face.
        return Math.min(Math.hypot(p.x - x, middle - y), Math.abs(p.x - x) + NEAR / 2)
      })
      const best = far.indexOf(Math.min(...far))
      return best >= 0 && (far[best] as number) < NEAR * 1.5 ? best : undefined
    },
    many: all.length,
    held: place < 0 ? undefined : place,
    onHeld: (i) => onHeld(i === undefined ? undefined : all[i]?.of.id),
    onOpen: (i) => all[i] && onOpen(all[i].of.id),
  })
  const is = all[place]?.of
  const zero = hour?.zero ?? (size ? size.tall * 0.53 : undefined)
  return (
    <div
      ref={box}
      className="so-line"
      dir="ltr"
      role="slider"
      tabIndex={0}
      aria-label={t`The last hour, trade by trade`}
      aria-valuemin={0}
      aria-valuemax={Math.max(1, all.length - 1)}
      aria-valuenow={Math.max(0, place)}
      aria-valuetext={is && `${calledOf(is.who)}, ${usd(is.usd)}, ${coinOf(thing(is.coin))}`}
      data-held={is ? '' : undefined}
      {...along}
    >
      {!list &&
        size &&
        BONES.map((tall, i) => {
          const x = 20 + ((size.wide - 40) / (BONES.length - 1)) * i
          const [up, middle] = [i % 2 === 0, size.tall * 0.53]
          const style = { left: x, top: up ? middle - tall : middle, height: tall }
          return <i key={tall} className="so-bone" data-up={up || undefined} style={style} />
        })}
      {all.map((p) => {
        const y = (p.up ? -1 : 1) * p.long
        const it = thing(p.of.coin)
        const place = { left: p.x, top: zero, ...weaves(it.tint), '--r': `${p.r}px` } as CSSProperties
        return (
          <span
            key={p.of.id}
            className="so-hung"
            data-up={p.up || undefined}
            data-held={p.of.id === held || undefined}
            style={place}
          >
            <svg
              width={12}
              height={p.long + 5}
              viewBox={`-6 ${p.up ? y - 5 : 0} 12 ${p.long + 5}`}
              style={{ top: p.up ? y - 5 : 0 }}
              aria-hidden="true"
            >
              <path d={threadTo(0, 0, y, 2.5)} />
              {!p.r && <circle cx={0} cy={y} r={3.2} />}
            </svg>
            {p.r > 0 && (
              <span style={{ top: p.up ? y - p.r * 2 : y, left: -p.r }}>
                <Face of={p.of.who} size={p.r * 2} />
                <span className="so-coin" style={{ width: p.r * 0.92, height: p.r * 0.92 }}>
                  <ThingLogo of={it} plain />
                </span>
              </span>
            )}
          </span>
        )
      })}
      <i className="so-zero" style={{ top: zero }} />
    </div>
  )
}
