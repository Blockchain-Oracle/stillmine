/** How a way brought what it brought: days beside each other, a line over months, weeks up and down, and where it all lies. */
import { t } from '@lingui/core/macro'
import type { Lies } from '@stillmine/core/earn/ways'
import { day, ltr, percent } from '@stillmine/core/say'
import { type CSSProperties, type KeyboardEvent, type PointerEvent, useMemo, useRef, useState } from 'react'
import { useMoney } from '../bindings.tsx'

const DAY = 86_400_000
type Days = readonly (readonly [day: number, stood: number])[]
const on = (d: number) => day(d * DAY, 'short')

const LINES = Array.from({ length: 12 }, (_, m) => m)
/** A day's twelve lines, as wide as a way's on Earn. */
const wave = (m: number) =>
  Array.from({ length: 15 }, (_, i) => {
    const y = 4 + 1.9 * Math.sin((i * 4 * Math.PI * 2) / 56 + m * 0.55)
    return `${i ? 'L' : 'M'}${i * 4} ${y.toFixed(2)}`
  }).join('')
const WAVES = LINES.map(wave)

/** As many of the last days as fit beside each other. */
const SHOWS = 6
export function Days({ of }: { of: Days }) {
  const list = of.slice(-SHOWS)
  const top = Math.max(...list.map(([, r]) => r), 0.0001)
  return (
    <div className="ea-days" dir="ltr">
      {list.map(([d, rate], i) => {
        const last = i === list.length - 1
        const share = Math.max(0, rate / top)
        return (
          <span key={d} data-now={last || undefined}>
            <span className="ea-lines" style={{ '--share': share.toFixed(4) } as CSSProperties}>
              {LINES.map((m) => (
                <svg
                  key={m}
                  viewBox="0 0 56 8"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  style={
                    {
                      '--m': m,
                      '--amp': Math.max(0.12, Math.min(1, share * 1.4)).toFixed(3),
                    } as CSSProperties
                  }
                >
                  <path d={WAVES[m]} />
                </svg>
              ))}
              <b>{ltr(percent(rate))}</b>
            </span>
            <small>{last ? t`Today` : on(d)}</small>
          </span>
        )
      })}
    </div>
  )
}

/** Never more points than this: the eye doesn't see them, and a phone has to draw them. */
const POINTS = 60
const [W, H, UNDER] = [360, 200, 16]
/** The line stops this far from the edge, so its dot is whole. */
const END = 14
export function Hill({ of, says }: { of: Days; says: 'share' | 'bill' | 'rate' }) {
  const box = useRef<HTMLDivElement>(null)
  const { price } = useMoney()
  const [held, setHeld] = useState<number>()
  const list = useMemo(() => {
    const step = Math.max(1, Math.ceil(of.length / POINTS))
    return of.filter((_, i) => (of.length - 1 - i) % step === 0)
  }, [of])
  const { line, hills, at } = useMemo(() => {
    const [low, high] = [Math.min(...list.map((d) => d[1])), Math.max(...list.map((d) => d[1]))]
    const range = high - low || high * 0.01 || 1
    const y = (v: number) => 14 + (1 - (v - low) / range) * (H - UNDER - 34)
    const x = (i: number) => (i / Math.max(1, list.length - 1)) * (W - END)
    const path = (k: number) =>
      list.map(([, v], i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${(H - (H - y(v)) * k).toFixed(1)}`).join('')
    return {
      line: path(1),
      // The room under it, in lines that follow it and lie flatter the lower they are.
      hills: [0.88, 0.77, 0.66, 0.55, 0.44, 0.33, 0.22, 0.11].map(path),
      at: (i: number) => ({ left: x(i) / W, top: y(list[i]?.[1] ?? 0) / H }),
    }
  }, [list])
  const near = (e: PointerEvent) => {
    const r = box.current?.getBoundingClientRect()
    if (!r) return
    const i = Math.round(((e.clientX - r.left) / r.width / (1 - END / W)) * (list.length - 1))
    setHeld(Math.max(0, Math.min(list.length - 1, i)))
  }
  const last = list.length - 1
  const keys = (e: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]
    if (!by) return
    e.preventDefault()
    setHeld(Math.max(0, Math.min(last, (held ?? last) + by)))
  }
  const i = held ?? last
  const [d, stood] = list[i] ?? [0, 0]
  const spot = at(i)
  const much = says === 'rate' ? ltr(percent(stood)) : price(stood)
  const when = i === last ? t`Today` : on(d)
  return (
    <div className="ea-hill">
      <div
        ref={box}
        dir="ltr"
        className="ea-line"
        role="slider"
        tabIndex={0}
        aria-label={t`How it went`}
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={i}
        aria-valuetext={`${much}, ${when}`}
        data-hold={held !== undefined || undefined}
        style={{ '--x': spot.left, '--y': spot.top } as CSSProperties}
        onKeyDown={keys}
        onBlur={() => setHeld(undefined)}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          near(e)
        }}
        onPointerMove={(e) => (e.pointerType === 'mouse' || held !== undefined) && near(e)}
        onPointerUp={(e) => e.pointerType !== 'mouse' && setHeld(undefined)}
        onPointerCancel={() => setHeld(undefined)}
        onPointerLeave={() => setHeld(undefined)}
      >
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          {hills.map((p, k) => (
            <path key={p} d={p} data-hill="" style={{ '--k': k } as CSSProperties} />
          ))}
          <path d={line} data-line="" />
        </svg>
        <u />
        <s />
      </div>
      <p className="ea-ends">
        {held === undefined ? (
          <>
            <span>{on(list[0]?.[0] ?? 0)}</span>
            <span>{t`Today`}</span>
          </>
        ) : (
          <span>
            <b>{much}</b>{' '}
            {says === 'share'
              ? t`for one share on ${when}`
              : says === 'bill'
                ? t`for one bill on ${when}`
                : t`a year, on ${when}`}
          </span>
        )}
      </p>
    </div>
  )
}

export function Weeks({ of }: { of: Days }) {
  const { money } = useMoney()
  const list = of.slice(-6)
  const most = Math.max(...list.map(([, v]) => Math.abs(v)), 0.0001)
  return (
    <div className="ea-weeks" dir="ltr">
      {list.map(([d, v]) => {
        const much = v * 100
        return (
          <span
            key={d}
            data-way={v < 0 ? 'down' : 'up'}
            style={{ '--v': (Math.abs(v) / most).toFixed(3) } as CSSProperties}
          >
            <b>{ltr(`${v < 0 ? '−' : '+'}${money(Math.abs(much))}`)}</b>
            <i />
            <small>{on(d)}</small>
          </span>
        )
      })}
    </div>
  )
}

/** Twenty-two lines of water, and each belongs to a place the money lies. */
const LEVELS = Array.from({ length: 22 }, (_, m) => m)
const LEVEL = LEVELS.map((m) =>
  Array.from({ length: 26 }, (_, i) => {
    const x = i * 6
    const y = 5 + m * 6.9 + 2.3 * Math.sin((x / 150) * 3 * Math.PI + m * 0.42)
    return `${i ? 'L' : 'M'}${x} ${y.toFixed(1)}`
  }).join(''),
)
const TONES = ['free', 'ink', 'mid', 'low'] as const
export function Tank({
  of,
  says,
  name,
}: {
  of: readonly (readonly [Lies, number])[]
  says: (is: Lies) => string
  name: 'usd' | 'xlm'
}) {
  const { rough } = useMoney()
  const all = of.reduce((sum, [, v]) => sum + v, 0) || 1
  // A place with anything in it has at least one line, and what can come out now is on top.
  const lines: (typeof TONES)[number][] = []
  of.forEach(([, v], i) => {
    const n = Math.max(1, Math.round((v / all) * LEVELS.length))
    for (let k = 0; k < n; k++) lines.push(TONES[Math.min(i, 3)] ?? 'low')
  })
  while (lines.length < LEVELS.length) lines.push(lines.at(-1) ?? 'ink')
  return (
    <section className="ea-tank" data-n={of.length}>
      <h3>{name === 'xlm' ? t`Where the Lumens are` : t`Where the dollars are`}</h3>
      <div>
        <svg viewBox="0 0 150 154" preserveAspectRatio="none" aria-hidden="true">
          {LEVEL.map((d, m) => (
            <path key={d} d={d} data-t={lines[m]} />
          ))}
        </svg>
        <ul>
          {of.map(([is, v], i) => (
            <li key={is}>
              <i data-t={TONES[Math.min(i, 3)]} />
              <span>
                <b>{rough(v)}</b>
                {says(is)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
