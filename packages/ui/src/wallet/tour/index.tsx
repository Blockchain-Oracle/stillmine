/**
 * The first time they're on Home, five things are shown where they really are. Our two lines come in from all round the
 * page, close round one of them, and go on to the next. The rest of the page waits in the dark.
 */
import { t } from '@lingui/core/macro'
import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useAroundWallet } from '../bindings.tsx'
import { useWide } from '../frame.tsx'
import { between, line, type Place } from '../round.ts'
import './tour.css'

/** How long the lines take from one place to the next, and from the edges of the page. */
const [GOES, COMES] = [640, 900]
/** How long they see their Home before anything stands over it. */
const SEEN = 600
/** How far the lines lie from a place, and how thick they are. The light ends inside them, so both are seen. */
const [ROOM, THICK] = [14, 4.5]
/** How far the lines go in and out when they're there, and how much further on their way. */
const [LIES, FLIES] = [0.09, 0.17]
/** Between the light and what's said about it. */
const GAP = 18
const CARD = 340

interface Stop {
  /** What carries `data-is`. */
  is: string
  title: string
  text: string
}
/** `touches`: this phone can be held against another one. */
const stops = (words: boolean, touches: boolean): Stop[] => [
  {
    is: 'pay',
    title: t`Pay anyone`,
    text: touches
      ? t`Hold your phones together, or use a name, an address or a code. Or make a link they can take it from.`
      : t`By name, address or code. Or make a link they can take it from.`,
  },
  {
    is: 'paid',
    title: t`Get paid`,
    text: touches
      ? t`Hold your phone to theirs, show your code, or send a link that asks for the exact amount.`
      : t`Show your code, or send a link that asks for the exact amount.`,
  },
  {
    is: 'plus',
    title: t`Swap, bridge and earn`,
    text: t`Everything you can start is behind the plus, on every page.`,
  },
  { is: 'activity', title: t`Everything that happened`, text: t`Every payment, with its receipt.` },
  {
    is: 'me',
    title: t`Your wallet`,
    text: words
      ? t`Your keys, your settings and your other wallets are behind its face.`
      : t`Your keys and settings are behind its face. Backup words bring this wallet back if you ever lose your passkey.`,
  },
]
const eases = (part: number) => 1 - (1 - part) ** 4
const less = (p: Place): Place => ({ ...p, w: p.w - 16, h: p.h - 16 })
const inside = (v: number) => Math.min(1, Math.max(0, v))

export default function Tour({
  words,
  onEnd,
}: {
  /** They have their backup words, or it can't be told from here. */
  words: boolean
  /** `saves`: they want to write their backup words down now. */
  onEnd: (saves?: boolean) => void
}) {
  const box = useRef<HTMLDialogElement>(null)
  const lines = useRef<(SVGPathElement | null)[]>([])
  const wide = useWide()
  const { touch } = useAroundWallet()
  const [touches] = useState(() => !!touch?.can()?.gives)
  /** The size of the page, and what of the five is on it. */
  const [page, setPage] = useState<{ w: number; h: number; all: (Stop & { at: Place })[] }>()
  const [now, setNow] = useState(0)
  const [ends, setEnds] = useState<{ saves?: boolean }>()
  /** Where the lines were last. */
  const last = useRef<Place>(undefined)
  const done = useRef(onEnd)
  done.current = onEnd

  useLayoutEffect(() => {
    document.querySelector('.sc')?.scrollTo(0, 0)
    if (!box.current?.open) box.current?.showModal()
    const measure = () => {
      const whole = box.current?.getBoundingClientRect()
      if (!whole?.width) return
      const all = stops(words, touches).flatMap((stop) => {
        const el = document.querySelector(`[data-is="${stop.is}"]`)?.getBoundingClientRect()
        if (!el?.width) return []
        const middle = { x: el.left - whole.left + el.width / 2, y: el.top - whole.top + el.height / 2 }
        const [w, h] = [el.width + ROOM * 2, el.height + ROOM * 2]
        // What's nearly as high as it's wide gets a circle, as the round buttons do. An egg isn't our mark.
        const at = w < h * 1.6 ? { ...middle, w: Math.max(w, h), h: Math.max(w, h) } : { ...middle, w, h }
        return [{ ...stop, at }]
      })
      if (!all.length) return done.current()
      setPage({ w: whole.width, h: whole.height, all })
    }
    // Home is seen as it is first. A phone also knows where things are only once they've been drawn.
    const id = setTimeout(measure, SEEN)
    window.addEventListener('resize', measure)
    return () => {
      clearTimeout(id)
      window.removeEventListener('resize', measure)
    }
  }, [words, touches])

  const stop = page?.all[now]
  const at = stop?.at
  const isLast = !!page && now === page.all.length - 1
  useEffect(() => {
    if (!page || !at) return
    /** All of the page is in the light. */
    const far = Math.hypot(page.w, page.h) * 2.4
    const open = { x: at.x, y: at.y, w: far, h: far }
    const from = last.current ?? open
    const to = ends ? open : at
    const takes = from.w === far || ends ? COMES : GOES
    const whole = `M0 0H${page.w}V${page.h}H0Z`
    const draw = (ms: number) => {
      const [first, second] = [inside(ms / takes), inside((ms - 90) / takes)]
      // As wide apart as in the mark while they're on their way. Then they lie close.
      const wave = (part: number) => LIES + FLIES * Math.sin(Math.PI * eases(part))
      last.current = between(from, to, eases(first))
      const [dark, white, yellow] = lines.current
      dark?.setAttribute('d', whole + line(less(from), less(to), eases(first), 0))
      yellow?.setAttribute('d', line(from, to, eases(first), wave(first)))
      white?.setAttribute('d', line(from, to, eases(second), -wave(second)))
    }
    const over = takes + 90
    const finish = () => {
      draw(over)
      if (ends) done.current(ends.saves)
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return finish()
    draw(0)
    const began = performance.now()
    let frame = requestAnimationFrame(function step(time) {
      const ms = Math.max(0, time - began)
      if (ms >= over) return finish()
      draw(ms)
      frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [page, at, ends])

  const end = (saves?: boolean) => {
    if (ends) return
    setEnds(saves ? { saves } : {})
  }
  const next = () => (isLast ? end(!words) : setNow(now + 1))
  /** Above it when it stands low, and under it when it stands high. */
  const low = !!page && !!at && at.y > page.h / 2
  const width = page ? Math.min(CARD, page.w - 32) : CARD
  const left =
    page && at
      ? wide
        ? Math.min(page.w - width - 16, Math.max(16, at.x - width / 2))
        : (page.w - width) / 2
      : 0
  const place: CSSProperties =
    page && at
      ? {
          ...{ width, left },
          ...(low ? { bottom: page.h - at.y + at.h / 2 + GAP } : { top: at.y + at.h / 2 + GAP }),
        }
      : {}
  return (
    <dialog
      ref={box}
      className="tr"
      aria-labelledby="tr-title"
      onCancel={(e) => [e.preventDefault(), end()]}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') next()
        if (e.key === 'ArrowLeft') setNow(Math.max(0, now - 1))
      }}
    >
      {page && (
        <svg
          className="tr-page"
          width={page.w}
          height={page.h}
          viewBox={`0 0 ${page.w} ${page.h}`}
          aria-hidden="true"
        >
          {['tr-dark', 'tr-white', 'tr-yellow'].map((is, i) => (
            <path
              key={is}
              className={is}
              fillRule="evenodd"
              strokeWidth={i ? THICK : 0}
              strokeLinejoin="round"
              ref={(el) => {
                lines.current[i] = el
              }}
            />
          ))}
        </svg>
      )}
      {page && stop && !ends && (
        <section key={stop.is} className="tr-card" data-low={low || undefined} style={place}>
          <div role="status">
            <h2 id="tr-title">{stop.title}</h2>
            <p>{stop.text}</p>
          </div>
          <div className="tr-foot">
            <span
              className="tr-marks"
              role="progressbar"
              aria-label={t`${now + 1} of ${page.all.length}`}
              aria-valuemin={1}
              aria-valuemax={page.all.length}
              aria-valuenow={now + 1}
            >
              {page.all.map((s, i) => (
                <i key={s.is} data-now={i === now || undefined} />
              ))}
            </span>
            <button type="button" className="tr-skip" onClick={() => end()}>
              {isLast ? (words ? null : t`Later`) : t`Skip`}
            </button>
            <button type="button" className="tr-next" onClick={next}>
              {isLast ? (words ? t`Done` : t`Save my words`) : t`Next`}
            </button>
          </div>
        </section>
      )}
    </dialog>
  )
}
