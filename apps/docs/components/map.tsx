'use client'
import Link from 'next/link'
import { useState } from 'react'
import type { parts as all } from '@/lib/map'
import { FOOT, HIGH, WIDE } from '@/lib/size'

type Parts = typeof all
const TALL = HIGH + FOOT

/** The wallet as in a manual: a thread from each part to its name, and each name is its page. */
export function Manual({ parts }: { parts: Parts }) {
  const [on, point] = useState<{ name: string; shows: boolean }>()
  const seen = parts.find((p) => p.name === on?.name)
  const mark = (name: string) => (on?.name === name ? '' : undefined)
  const names = (side: string) => (
    <ul className={`map-names map-${side}`}>
      {parts.map(
        (p) =>
          p.side === side && (
            <li key={p.name} data-ink={p.ink} style={{ top: `${(p.at / TALL) * 100}%` }}>
              <Link
                href={p.page}
                onPointerEnter={(e) => e.pointerType === 'mouse' && point({ name: p.name, shows: true })}
                onPointerLeave={() => point(undefined)}
                onFocus={(e) => e.target.matches(':focus-visible') && point({ name: p.name, shows: true })}
                onBlur={() => point(undefined)}
              >
                {p.name}
              </Link>
            </li>
          ),
      )}
    </ul>
  )
  const threads = (side: string) => (
    <svg
      className={`map-out map-${side}`}
      viewBox={`0 0 100 ${TALL}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {parts.map((p) => {
        if (p.side !== side) return null
        const d =
          side === 'left'
            ? `M0 ${p.at}C58 ${p.at} 42 ${p.edge} 100 ${p.edge}`
            : `M100 ${p.at}C42 ${p.at} 58 ${p.edge} 0 ${p.edge}`
        return <Thread key={p.name} ink={p.ink} on={mark(p.name)} d={d} />
      })}
    </svg>
  )
  return (
    <div className="map" data-on={on && ''} data-shows={on?.shows ? '' : undefined}>
      {names('left')}
      {threads('left')}
      <div className="map-phone">
        <div className="map-screen">
          {/* biome-ignore lint/performance/noImgElement: already the size it's shown at, twice over */}
          <img src="/shots/home.webp" alt="The wallet’s Home on a phone" width={WIDE * 2} height={HIGH * 2} />
          {on?.shows && seen && (
            // biome-ignore lint/performance/noImgElement: already the size it's shown at, twice over
            <img key={seen.shot} className="map-shot" src={`/shots/${seen.shot}.webp`} alt="" />
          )}
        </div>
        <svg className="map-in" viewBox={`0 0 ${WIDE} ${TALL}`} aria-hidden="true">
          {parts.map(({ name, ink, thread, ring, spot: { x, y, w, h } }) => (
            <Thread key={name} ink={ink} on={mark(name)} d={thread}>
              {ring ? (
                <path className="ring" d={ring} />
              ) : (
                <rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx={h / 2} />
              )}
            </Thread>
          ))}
        </svg>
        {parts.map(({ name, page, spot: { x, y, w, h } }) => (
          <Link
            key={name}
            href={page}
            tabIndex={-1}
            aria-hidden="true"
            className="map-spot"
            style={{
              left: `${((x - w / 2) / WIDE) * 100}%`,
              top: `${((y - h / 2) / TALL) * 100}%`,
              width: `${(w / WIDE) * 100}%`,
              height: `${(h / TALL) * 100}%`,
            }}
            onPointerEnter={(e) => e.pointerType === 'mouse' && point({ name, shows: false })}
            onPointerLeave={() => point(undefined)}
          />
        ))}
      </div>
      {threads('right')}
      {names('right')}
    </div>
  )
}

/** Drawn twice: a dark line under the coloured one, so it stays a thread on any ground. */
const Thread = ({
  d,
  ink,
  on,
  children,
}: {
  d: string
  ink: string
  on?: string
  children?: React.ReactNode
}) => (
  <g data-ink={ink} data-on={on}>
    {['under', 'over'].map((line) => (
      <g key={line} className={line}>
        <path d={d} />
        {children}
      </g>
    ))}
  </g>
)
