/**
 * What opens a wallet, drawn: every key is a line that runs into its face. They lie side by side like a cable, turn the same
 * corners and never cross. The address's old key is the one that's cut, and only once Stellar says it is.
 */
import { type CSSProperties, type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { Plus } from '../../icons/bold.tsx'
import { Laptop, Mobile, Page, Unknown } from '../../icons/bold-safe.tsx'
import type { Icon } from '../../icons.tsx'
import { Face } from '../face.tsx'
import { Portrait } from '../send/portrait.tsx'
import type { Listed } from './keys.ts'

/**
 * `on`: it opens the wallet. `open`: so does the old one, and it shouldn't. `none`: it isn't there yet. `off`: it's cut.
 * `sees`: a site's. It ends before the ring round the face, and gets no further by itself.
 */
export type Is = 'on' | 'open' | 'none' | 'off' | 'sees'
export interface Strand {
  id: string
  is: Is
  mark: ReactNode
  name: string
  note: ReactNode
  /** What it's called when there are two alike. */
  tag?: string | undefined
  /** It has a logo of its own, so it needs no round mark. */
  logo?: boolean
  onPress?: (() => void) | undefined
}

export const markOf = (k: Pick<Listed, 'is' | 'kind'>): Icon =>
  k.is === 'words' ? Page : k.is === 'other' ? Unknown : k.kind === 'laptop' ? Laptop : Mobile
/** The round mark a line comes out of. */
export const Mark = ({ is, children }: { is: Is; children: ReactNode }) => (
  <span className="sf-mark" data-is={is} aria-hidden="true">
    {children}
  </span>
)

/** All in pixels, and as in the styles: a row, the face with its ring, and the room for the marks. */
const [ROW, HEAD, MARKS] = [68, 158, 48]
/** The same with a ring that closes the face off: where the face's part ends, and where its lines do. */
const [CLOSED, STOPS, THROUGH] = [178, 160, 132]
/** Between two lines, the innermost corner, and the corner into a mark. */
const [LANE, TURN, IN] = [6, 20, 11]
/** So many lines that they'd leave no room for the names lie closer. */
const laneOf = (of: number) => Math.min(LANE, 60 / of)
/** How much is missing where it's cut. */
const GAP = 13

/** Where the marks begin: every line but the last passes beside them. */
const besideOf = (of: number) => 12 + of * laneOf(of)
/** Where the first row begins, under the corners. */
const underOf = (of: number, head: number) => head + (of ? 34 + of * laneOf(of) : 0)

function lineOf(at: number, of: number, width: number, cut: boolean, head: number, from: number) {
  const gap = laneOf(of)
  const [out, back] = [at * gap, (of - 1 - at) * gap]
  // The first corner's innermost line is the last one's, and the second corner's is the first one's.
  const [near, far] = [TURN + back, TURN + out]
  const x = width / 2 + ((of - 1) / 2 - at) * gap
  const y = head + 16 + back
  const lane = besideOf(of) - IN - out
  const row = underOf(of, head) + at * ROW + ROW / 2
  const down = [`M${x} ${from}`, `V${y - near}`, `A${near} ${near} 0 0 1 ${x - near} ${y}`].join('')
  const on = [
    `A${far} ${far} 0 0 0 ${lane} ${y + far}`,
    `V${row - IN}`,
    `A${IN} ${IN} 0 0 0 ${lane + IN} ${row}`,
    `H${besideOf(of) + 8}`,
  ].join('')
  if (!cut) return `${down}H${lane + far}${on}`
  // One pair of scissors goes through all of them at a slant. Only the outermost has room for its ends to spring up.
  const here = (x - near + lane + far) / 2 + back * 0.6
  const ends = back ? ['', ''] : ['q-7 -1 -8 -9', `M${here - GAP + 7} ${y - 9}q-1 8 -7 9`]
  return [`${down}H${here + GAP}`, ends[0], ends[1] || `M${here - GAP} ${y}`, `H${lane + far}${on}`].join('')
}

/**
 * A face behind its ring: what's connected gets as far as that. `open`: how much of the ring is missing, from 0 to 1.
 * `at`: where, in degrees from the right and round with the clock.
 */
export function Ringed({
  owner,
  name,
  size,
  open,
  at,
}: {
  owner: string
  name: string
  size: number
  open: number
  at: number
}) {
  const gap = open ? 16 + 44 * Math.min(1, open) : 0
  /** Three pixels, in the drawing's own measure. */
  const thick = 600 / (size * 1.44)
  return (
    <span className="sf-ring" style={{ '--size': `${size}px` } as CSSProperties} aria-hidden="true">
      <svg viewBox="-100 -100 200 200" aria-hidden="true">
        <circle
          r={100 - thick / 2}
          strokeWidth={thick}
          pathLength={360}
          style={{ strokeDasharray: `${360 - gap} ${gap}`, transform: `rotate(${at + gap / 2}deg)` }}
        />
      </svg>
      <Face of={owner} name={name} size={size} />
    </span>
  )
}

/** `of`: nothing, while it's being read. `ring`: how far the ring round the face is open, for lines that stop at it. */
export function Strands({
  owner,
  name,
  of,
  ring,
}: {
  owner: string
  name: string
  of: Strand[] | undefined
  ring?: number
}) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const fit = () => setWidth(el.offsetWidth)
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  const many = of?.length ?? 3
  const head = ring === undefined ? HEAD : CLOSED
  const under = underOf(many, head)
  const from = (is: Is) => (ring === undefined ? HEAD - 5 : is === 'on' ? THROUGH : STOPS)
  return (
    <div className="sf-all" ref={box} data-waits={!of || undefined}>
      {!!of?.length && width > 0 && (
        <svg
          key={many}
          width={width}
          height={under + many * ROW}
          viewBox={`0 0 ${width} ${under + many * ROW}`}
          aria-hidden="true"
        >
          {of.map((s, i) => (
            <path
              key={s.id}
              data-is={s.is}
              d={lineOf(i, many, width, s.is === 'off', head, from(s.is))}
              {...((s.is === 'on' || s.is === 'sees') && { pathLength: 1 })}
              style={{ animationDelay: `${i * 70}ms` }}
            />
          ))}
        </svg>
      )}
      <div className="sf-face" style={{ height: head, marginBottom: under - head }}>
        {ring === undefined ? (
          <Portrait of={owner} name={name} size={104} />
        ) : (
          <Ringed {...{ owner, name }} size={104} open={ring} at={90} />
        )}
      </div>
      <ul style={{ paddingInlineStart: besideOf(many) }} aria-busy={!of}>
        {of
          ? of.map((s) => (
              <li key={s.id}>
                <button type="button" className="sf-row" disabled={!s.onPress} onClick={s.onPress}>
                  {s.logo ? s.mark : <Mark is={s.is}>{s.is === 'none' ? <Plus size={18} /> : s.mark}</Mark>}
                  <span className="pk-what">
                    <b>{s.name}</b>
                    {s.note && <small data-is={s.is}>{s.note}</small>}
                  </span>
                  {s.tag && <b className="sf-tag">{s.tag}</b>}
                </button>
              </li>
            ))
          : [120, 150, 104].map((long) => (
              <li key={long} className="sf-row">
                <i className="ghost" style={{ width: MARKS - 4, height: MARKS - 4, borderRadius: 99 }} />
                <i className="ghost" style={{ width: long, height: 15 }} />
              </li>
            ))}
      </ul>
    </div>
  )
}

/** One of them, lying down: from the key to the face. Cut, it falls. */
export const OneStrand = ({
  is,
  owner,
  name,
  children,
}: {
  is: Is
  owner: string
  name: string
  children: ReactNode
}) => (
  <div className="sf-one" data-is={is} aria-hidden="true">
    <Mark is={is}>{children}</Mark>
    <svg width="132" height="84" viewBox="0 0 132 84" aria-hidden="true">
      <path d="M2 30C22 40 44 45 66 45" pathLength={1} />
      <path d="M130 30C110 40 88 45 66 45" pathLength={1} />
    </svg>
    <Face of={owner} name={name} size={72} />
  </div>
)
