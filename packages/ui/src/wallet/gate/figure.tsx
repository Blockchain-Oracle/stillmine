/**
 * What's protected, in the middle, and the two lines of our mark round it. They aren't there while the old key still
 * works. The first fills in while an address is made, the second while it becomes quantum-safe, and closed means safe.
 */
import { memo, type ReactNode, useEffect, useRef } from 'react'
import xlm from '../../logos/xlm.svg'
import { Face } from '../face.tsx'
import {
  clamp,
  drawn,
  drawnOver,
  glides,
  knock,
  LARGE,
  lands,
  OTHER,
  placed,
  RING,
  shades,
  TALES,
  THICK,
} from './lines.ts'
import { put, type Wire, Wired } from './wire.tsx'
import './figure.css'

/** How near to the next step its lines may come before that step is really done. */
const NEARLY = 0.92
/** How long what's done takes to be drawn, a quarter turn of a lock, and once round for something that reads. */
const [CATCHES, TURNS, ROUND] = [420, 1_100, 1_500]
/** A new middle comes to stand, and the lines draw close once everything's done. */
const [COMES, CLOSES] = [520, 640]
/** How much of the ring something that reads takes up. */
const SEES = 0.2
const TRACK = drawn(placed(RING, LARGE)) + drawn(placed(OTHER, LARGE))

/** How far a real piece of work is: which step it's in, and about how long that one takes. */
export interface Doing {
  at: number
  of: number
  ms: number
  /** It isn't going on now, so nothing is drawn ahead of what's done. */
  still?: boolean
}
interface Props {
  /** Whose face stands in it. */
  of?: string | undefined
  /** The lines are there for as far as this is. */
  doing?: Doing | undefined
  /** Nobody but its owner can move the money, and Stellar said so. */
  lit?: boolean
  /** It has only just become so: they see the last of it being drawn, and the lines draw close. */
  closes?: boolean
  /** Something is being read: a piece of line goes round until it's known. */
  reads?: boolean
  /** Whose yes is waited for, or whose key it is, on its edge. */
  badge?: ReactNode
  /** It's being opened, so it turns like a lock. */
  turns?: boolean | undefined
  /** It begins as our icon, and winds open. */
  unfolds?: boolean | undefined
  /** What stands in the middle while there's no face. */
  children?: ReactNode
}

/** On a white page they're ink and the wallet's own colour. On the colour the page says what they are. */
const [ONE, TWO] = [
  shades('var(--line-one, var(--color-ink))', '#000'),
  shades('var(--line-two, var(--accent))', 'var(--line-two-shade, #000)'),
]

export const Figure = memo(function Figure(props: Props) {
  const { of, badge, children, unfolds } = props
  /** The second line, the first, and where the second goes over it. */
  const lines = useRef<[Wire, Wire, Wire]>([[], [], []])
  const track = useRef<SVGPathElement>(null)
  const heart = useRef<HTMLSpanElement>(null)
  const wants = useRef(props)
  wants.current = props
  /** How much of both lines is there, how far they've turned, and since when what's in the middle is. */
  const is = useRef<{ much: number; turn: number; since: number; what: string }>(undefined)
  const { at, of: steps, still } = props.doing ?? {}
  const what = of ?? (children ? 'something' : 'nobody')
  // biome-ignore lint/correctness/useExhaustiveDependencies: whatever changes starts it moving again
  useEffect(() => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const start = performance.now()
    is.current ??= {
      much: wants.current.closes ? 0.72 : 0,
      turn: 0,
      since: Number.NEGATIVE_INFINITY,
      what,
    }
    const now = is.current
    if (now.what !== what) [now.what, now.since] = [what, start]
    const [two, one, over] = lines.current
    const middle = (much: number) =>
      heart.current?.style.setProperty('transform', `scale(${Math.max(0.001, much).toFixed(3)})`)
    let last = start
    /** Draws it as it is after so long, and says whether it goes on moving. */
    const draw = (t: number): boolean => {
      const [gone, ms] = [t - last, t - start]
      last = t
      const { doing, lit, closes, turns, reads } = wants.current
      if (unfolds && !calm && ms < TALES.hello.rests) {
        const { a, b, thick, things, ...how } = TALES.hello.at(ms)
        put(two, drawn(b), thick)
        put(one, drawn(a), thick)
        put(over, (layer) => drawnOver({ b, thick, ...how }, 1, layer), thick)
        middle(things.xlm?.is ?? 1)
        track.current?.setAttribute('opacity', '0')
        now.much = 1
        return true
      }
      track.current?.setAttribute('opacity', '1')
      middle(calm ? 1 : lands(t - now.since, 0, COMES))
      if (reads) {
        // Once round, and on: the end of the line is where it begins.
        const from = calm ? 0 : (ms / ROUND) % 1
        const ring = placed(RING, LARGE)
        const all = ring.length - 1
        const some = Array.from(
          { length: Math.round(all * SEES) },
          (_, i) => ring[(Math.round(from * all) + i) % all] ?? [0, 0],
        )
        put(two, '', THICK)
        put(one, drawn(some as typeof ring), THICK)
        put(over, '', THICK)
        return !calm
      }
      const done = doing ? doing.at / doing.of : lit ? 1 : 0
      const nearly = doing && !doing.still ? (doing.at + NEARLY) / doing.of : done
      if (calm) now.much = done
      else if (now.much < done) now.much = Math.min(done, now.much + gone / (closes ? CLOSES : CATCHES) / 2)
      else if (now.much > nearly) now.much = Math.max(nearly, now.much - gone / CATCHES / 2)
      else if (doing) now.much = Math.min(nearly, now.much + ((gone / doing.ms) * NEARLY) / doing.of)
      // A quarter turn puts every wave where the next one was, so it can always stop there.
      const quarter = Math.PI / 2
      if (turns && !calm) now.turn += (gone / TURNS) * quarter
      else if (now.turn % quarter)
        now.turn = Math.min(Math.ceil(now.turn / quarter) * quarter, now.turn + (gone / TURNS) * quarter)
      const part = (now.turn % quarter) / quarter
      const turn = glides(part, 0, 0.72) * quarter
      // Both lines are closed, and draw together once.
      const shut = closes && !calm ? knock(ms, CLOSES * 0.56) : 0
      const radius = LARGE - 9 * shut
      const [a, b] = [placed(RING, radius, turn), placed(OTHER, radius, turn)]
      const [first, second] = [clamp(now.much * 2), clamp(now.much * 2 - 1)]
      put(two, drawn(b, second), THICK)
      put(one, drawn(a, first), THICK)
      put(over, (layer) => drawnOver({ b, woven: radius, tight: 1, thick: THICK }, second, layer), THICK)
      return (
        !calm &&
        (now.much !== nearly ||
          !!now.turn !== !!turns ||
          !!turns ||
          part > 0 ||
          t - now.since < COMES ||
          (!!closes && ms < CLOSES * 3))
      )
    }
    let frame = 0
    const step = (t: number) => {
      if (draw(Math.max(t, start))) frame = requestAnimationFrame(step)
    }
    if (calm) now.much = 0
    step(start)
    return () => cancelAnimationFrame(frame)
  }, [what, at, steps, still, props.lit, props.closes, props.turns, props.reads, unfolds])
  return (
    <span className="fg" aria-hidden="true">
      <svg viewBox="-30 -30 360 360" aria-hidden="true">
        <path ref={track} className="fg-track" d={TRACK} />
        <Wired to={lines.current[0]} end="round" strokes={TWO} />
        <Wired to={lines.current[1]} end="round" strokes={ONE} />
        <Wired to={lines.current[2]} end="butt" strokes={TWO} />
      </svg>
      <span className="fg-middle">
        <span ref={heart} className="fg-heart" data-is={of ? 'face' : children ? 'thing' : 'coin'}>
          {/* Its bold drawing: fine lines would be lost beside these two. */}
          {of ? <Face of={of} size={30} /> : (children ?? <img src={xlm} alt="" />)}
        </span>
      </span>
      {badge && <span className="fg-badge">{badge}</span>}
    </span>
  )
})
