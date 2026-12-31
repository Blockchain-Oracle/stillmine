/** The sheet with the 24 words: covered until somebody holds it open, and then the check that they wrote them down. */
import { t } from '@lingui/core/macro'
import { type PointerEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { Eye } from '../../icons/bold.tsx'
import { Tick } from '../../icons/bold-more.tsx'
import { Copy } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useSaved } from '../bindings.tsx'
import { SeeRest, TextButton } from '../pieces-more.tsx'
import { useWhole } from '../whole.ts'
import { useQuestions } from './new-words.ts'
import { HOLD, Paper } from './paper.tsx'
import { Step } from './step.tsx'

/** How long the right word stands in its place before the next one is asked. */
const LANDS = 700
const NONE = '\u00a0'

/**
 * Nobody says they wrote down words they haven't seen: on a small screen the button first shows the rest. Until it's
 * held, the words aren't on the page at all. They're covered again as soon as another window is in front.
 */
export function Written({
  all,
  title,
  says,
  again,
  onBack,
  onDone,
}: {
  all: string[]
  title: string
  says: ReactNode
  /** They've just asked for them with their passkey, so it opens by itself. */
  again?: boolean
  onBack: () => void
  /** `copied`: they took them with them, so there's no handwriting to check. */
  onDone: (copied: boolean) => void
}) {
  const { owner, name } = useSaved()
  const [held, setHeld] = useState(false)
  const [open, setOpen] = useState(!!again)
  /** They stay until the cover is over them. */
  const [there, setThere] = useState(!!again)
  const [copied, setCopied] = useState<'yes' | 'no'>()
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
      setThere(false)
    }
    const away = () => document.hidden && cover()
    window.addEventListener('blur', cover)
    document.addEventListener('visibilitychange', away)
    return () => {
      window.removeEventListener('blur', cover)
      document.removeEventListener('visibilitychange', away)
    }
  }, [])
  const holds = () => {
    setThere(true)
    setHeld(true)
  }
  const hold = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button) return
    // A finger that slides a little still holds it.
    e.currentTarget.setPointerCapture(e.pointerId)
    holds()
  }
  const uncovered = held || open
  const copy = () =>
    navigator.clipboard.writeText(all.join(' ')).then(
      () => setCopied('yes'),
      () => setCopied('no'),
    )
  const took = copied === 'yes'
  const saved = () => {
    // Any other app can read what was copied, so it doesn't stay there.
    void navigator.clipboard.writeText('').catch(() => undefined)
    onDone(true)
  }
  return (
    <Step
      {...{ is: 'written', title, onBack, end }}
      says={took ? t`Copied. Paste them somewhere only you can open.` : says}
      wrong={copied === 'no' ? t`Couldn’t copy. Write them down instead.` : undefined}
      art={
        <Paper {...{ owner, name }} cover open={uncovered} onShut={() => setThere(false)}>
          <ol className="lf-words" dir="ltr" data-shut={!open || undefined} aria-hidden={!open}>
            {all.map((w, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: a word can come twice, its place can't
              <li key={i}>
                <i>{i + 1}</i>
                <b>{there ? w : NONE}</b>
              </li>
            ))}
          </ol>
        </Paper>
      }
      acts={
        // Pasting them somewhere takes them to another window, and that covers the words. They go on from here all the same.
        took ? (
          <>
            <Button onClick={saved}>{t`I saved them`}</Button>
            <TextButton onClick={copy}>{t`Copy again`}</TextButton>
          </>
        ) : (
          <>
            {!open ? (
              <Button
                className="lf-hold"
                data-held={held || undefined}
                onPointerDown={hold}
                onPointerUp={() => setHeld(false)}
                onPointerCancel={() => setHeld(false)}
                onContextMenu={(e) => e.preventDefault()}
                onKeyDown={(e) => {
                  if (e.key !== ' ' && e.key !== 'Enter') return
                  e.preventDefault()
                  if (!e.repeat) holds()
                }}
                onKeyUp={() => setHeld(false)}
                // A screen reader presses, and has no way to hold.
                onClick={(e) => {
                  if (e.detail) return
                  setThere(true)
                  setOpen(true)
                }}
              >
                <Eye size={22} /> {t`Hold to see them`}
              </Button>
            ) : seen ? (
              <Button onClick={() => onDone(false)}>{again ? t`Done` : t`I wrote them down`}</Button>
            ) : (
              <SeeRest onClick={down} />
            )}
            <TextButton onClick={copy}>
              <Copy size={18} /> {t`Copy`}
            </TextButton>
          </>
        )
      }
    />
  )
}

/** Three of their places, one at a time, on the same sheet. `onDone` runs once all three were found. */
export function Checked({ all, onBack, onDone }: { all: string[]; onBack: () => void; onDone: () => void }) {
  const { owner, name } = useSaved()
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
    <Step
      is="checking"
      title={now ? t`Which one is word ${now.n}?` : t`Look at your paper`}
      onBack={onBack}
      parts={{ of: asked.length, at }}
      art={
        <Paper {...{ owner, name }}>
          <ol className="lf-words" data-check dir="ltr" aria-hidden="true">
            {all.map((w, i) => {
              const n = i + 1
              const is = found.includes(n) ? 'found' : n === now?.n ? 'now' : undefined
              return (
                <li key={n} data-is={is}>
                  <i>{n}</i>
                  <b>{is === 'found' ? w : NONE}</b>
                  {is === 'found' && <Tick size={14} />}
                </li>
              )
            })}
          </ol>
        </Paper>
      }
      wrong={now && wrong ? t`“${wrong}” isn’t word ${now.n}.` : undefined}
      acts={<TextButton onClick={onBack}>{t`See them again`}</TextButton>}
    >
      <div key={now?.n} className="lf-pick" data-n={now?.n}>
        {now?.among.map((w) => (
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
    </Step>
  )
}
