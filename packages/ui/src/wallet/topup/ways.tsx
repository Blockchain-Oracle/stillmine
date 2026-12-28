/**
 * The ways money can go, each with a line of its own that runs down into their face, or out of it. A line fills only while
 * money is on it, and only as far as that money is.
 */
import type { CSSProperties } from 'react'
import { useBalance } from '../balance.tsx'
import { useHide, useHome, useMoney, useSaved } from '../bindings.tsx'
import { Face } from '../face.tsx'

export interface Way {
  id: string
  name: string
  /** How long it takes, or why it can't be used. */
  says: string
  marks: string[]
  /** What pressing it does, when it does it right here. */
  act?: string | undefined
  /** How far the money on it is, up to 1. */
  full?: number
  /** Nothing: it can't be used now, and `says` tells why. */
  onPress?: () => void
}

/** All in pixels, and as in the styles: a row, their own place, the gutter, and what's between two lines in it. */
const [ROW, MINE, GUTTER, LANE] = [68, 84, 56, 7]
/** The middle of their face. */
const FACE = 28

/** From its row, round a corner, along a lane of its own, into their face. Nobody's line crosses another's. */
function lineOf(at: number, of: number, out: boolean) {
  const high = of * ROW + MINE
  // The farthest row has the outermost lane, so it passes the others without touching them.
  const near = out ? at : of - 1 - at
  const x = FACE + 10 - near * LANE
  const row = out ? MINE + at * ROW + ROW / 2 : at * ROW + ROW / 2
  const face = out ? MINE / 2 : high - MINE / 2
  const to = Math.sign(face - row)
  const bend = 20
  return [
    `M${GUTTER - 4} ${row}`,
    `C${x + 4} ${row} ${x} ${row + to * 4} ${x} ${row + to * bend}`,
    `L${x} ${face - to * 40}`,
    `C${x} ${face - to * 24} ${FACE} ${face - to * 24} ${FACE} ${face}`,
  ].join('')
}

export function Ways({ of, out = false }: { of: Way[]; out?: boolean }) {
  const { owner, name } = useSaved()
  const { data } = useHome()
  const { total } = useBalance(data, false)
  const { money } = useMoney()
  const hide = useHide()
  const high = of.length * ROW + MINE
  return (
    <div className="tu" data-out={out || undefined} style={{ '--rows': of.length } as CSSProperties}>
      <svg key={`${out}`} viewBox={`0 0 ${GUTTER} ${high}`} width={GUTTER} height={high} aria-hidden="true">
        {of.map((w, i) => (
          <g key={w.id} data-way={w.id} data-shut={!w.onPress && !w.full ? '' : undefined}>
            <path d={lineOf(i, of.length, out)} pathLength={1} style={{ '--at': i } as CSSProperties} />
            {w.full !== undefined && (
              <path
                className="tu-full"
                d={lineOf(i, of.length, out)}
                pathLength={1}
                style={{ strokeDashoffset: 1 - w.full }}
              />
            )}
            <circle cx={GUTTER - 4} cy={(out ? MINE : 0) + i * ROW + ROW / 2} r={3} />
          </g>
        ))}
      </svg>
      <ul>
        {of.map((w) => (
          <li key={w.id}>
            <button
              type="button"
              className="tu-way"
              data-runs={(!w.onPress && !!w.full) || undefined}
              disabled={!w.onPress}
              onClick={w.onPress}
            >
              <span className="pk-what">
                <b>{w.name}</b>
                <small role={w.full === undefined ? undefined : 'status'}>{w.says}</small>
              </span>
              {w.act ? (
                <span className="tu-act">{w.act}</span>
              ) : (
                <span className="tu-marks" aria-hidden="true">
                  {w.marks.map((src, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: always the same ones, and a phone's pictures aren't words
                    <img key={i} src={src} alt="" />
                  ))}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      <div className="tu-mine">
        <Face of={owner} name={name} size={FACE * 2} />
        <span className="pk-what">
          <b>{name}</b>
          <small>{total === undefined ? data && '—' : hide(money(total))}&nbsp;</small>
        </span>
      </div>
    </div>
  )
}
