/** The sheet with the 24 words: covered until somebody holds it open, and then the check that they wrote them down. */
import { t } from '@lingui/core/macro'
import { type PointerEvent, useCallback, useEffect, useRef, useState } from 'react'
import { Eye } from '../../icons/bold.tsx'
import { Tick } from '../../icons/bold-more.tsx'
import { Button } from '../../parts.tsx'
import { SeeRest, TextButton, Wrong } from '../pieces.tsx'
import { Foot } from '../swap/deal.tsx'
import { useWhole } from '../whole.ts'
import { useQuestions } from './new-words.ts'
import { printOf } from './print.ts'

/** Milliseconds they hold it before it's open. As long as in the styles. */
const HOLD = 900
/** How long the right word stands in its place before the next one is asked. */
const LANDS = 700

const Print = ({ of }: { of: string }) => (
  <svg className="sf-print" viewBox="0 0 360 440" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <path d={printOf(of, 360, 440)} />
  </svg>
)

/**
 * Nobody says they wrote down words they haven't seen: on a small screen the button first shows the rest. Until it's
 * held, the words aren't on the page at all. They're covered again as soon as another window is in front.
 */
export function Written({ all, owner, onDone }: { all: string[]; owner: string; onDone: () => void }) {
  const [held, setHeld] = useState(false)
  const [open, setOpen] = useState(false)
  const { end, seen, down } = useWhole(open ? 'open' : 'shut')
  useEffect(() => {
    if (!held || open) return
    const id = setTimeout(() => setOpen(true), HOLD)
    return () => clearTimeout(id)
  }, [held, open])
  useEffect(() => {
    const cover = () => {
      setOpen(false)
      setHeld(false)
    }
    const away = () => document.hidden && cover()
    window.addEventListener('blur', cover)
    document.addEventListener('visibilitychange', away)
    return () => {
      window.removeEventListener('blur', cover)
      document.removeEventListener('visibilitychange', away)
    }
  }, [])
  const hold = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button) return
    // A finger that slides a little still holds it.
    e.currentTarget.setPointerCapture(e.pointerId)
    setHeld(true)
  }
  const there = held || open
  return (
    <>
      <div className="sf-sheet" data-open={open || undefined} data-held={held || undefined}>
        <ol className="sf-words" dir="ltr" aria-hidden={!open}>
          {all.map((w, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a word can come twice, its place can't
            <li key={i}>
              <i>{i + 1}</i>
              <b>{there ? w : '\u00a0'}</b>
            </li>
          ))}
        </ol>
        <Print of={owner} />
      </div>
      <span ref={end} />
      <Foot>
        {!open ? (
          <Button
            className="sf-hold"
            data-held={held || undefined}
            onPointerDown={hold}
            onPointerUp={() => setHeld(false)}
            onPointerCancel={() => setHeld(false)}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => {
              if (e.key !== ' ' && e.key !== 'Enter') return
              e.preventDefault()
              if (!e.repeat) setHeld(true)
            }}
            onKeyUp={() => setHeld(false)}
            // A screen reader presses, and has no way to hold.
            onClick={(e) => e.detail === 0 && setOpen(true)}
          >
            <Eye size={22} /> {t`Hold to see them`}
          </Button>
        ) : seen ? (
          <Button onClick={onDone}>{t`I wrote them down`}</Button>
        ) : (
          <SeeRest onClick={down} />
        )}
      </Foot>
    </>
  )
}

/** Three of their places, one at a time, on the same sheet. `onDone` runs once all three were found. */
export function Checked({
  all,
  owner,
  onDone,
  onAgain,
}: {
  all: string[]
  owner: string
  onDone: () => void
  onAgain: () => void
}) {
  const asked = useQuestions(all)
  const [at, setAt] = useState(0)
  const [not, setNot] = useState<string[]>([])
  const [right, setRight] = useState(false)
  const ends = useRef(onDone)
  ends.current = onDone
  const last = at === asked.length - 1
  const next = useCallback(() => {
    setNot([])
    setRight(false)
    setAt((n) => n + 1)
  }, [])
  useEffect(() => {
    if (!right) return
    const id = setTimeout(() => (last ? ends.current() : next()), LANDS)
    return () => clearTimeout(id)
  }, [right, last, next])
  const now = asked[at]
  const found = asked.slice(0, right ? at + 1 : at).map((a) => a.n)
  const wrong = not.at(-1)
  return (
    <>
      <div className="sf-sheet" data-check>
        <ol className="sf-words" dir="ltr" aria-hidden="true">
          {all.map((w, i) => {
            const n = i + 1
            const is = found.includes(n) ? 'found' : n === now?.n ? 'now' : undefined
            return (
              <li key={n} data-is={is}>
                <i>{n}</i>
                <b>{is === 'found' ? w : '\u00a0'}</b>
                {is === 'found' && <Tick size={14} />}
              </li>
            )
          })}
        </ol>
        <Print of={owner} />
      </div>
      <Foot>
        {now && (
          <>
            <p className="sf-asks" role="status">
              <b>{t`Which one is word ${now.n}?`}</b>
              <span>{t`${at + 1} of ${asked.length}`}</span>
            </p>
            <div key={now.n} className="sf-pick" data-n={now.n}>
              {now.among.map((w) => (
                <button
                  key={w}
                  type="button"
                  disabled={right || not.includes(w)}
                  data-right={(right && w === all[now.n - 1]) || undefined}
                  onClick={() => (w === all[now.n - 1] ? setRight(true) : setNot([...not, w]))}
                >
                  {w}
                </button>
              ))}
            </div>
          </>
        )}
        <Wrong>{now && wrong ? t`“${wrong}” isn’t word ${now.n}.` : undefined}</Wrong>
        <TextButton onClick={onAgain}>{t`See them again`}</TextButton>
      </Foot>
    </>
  )
}
