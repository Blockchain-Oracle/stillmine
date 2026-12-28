/**
 * The page before a wallet is open. One picture, a few words, and what to press, always in the same place: under each
 * other on a phone, side by side on a computer. It's yellow as our icon is, until there's an address: then it has the
 * colour of that one.
 */
import { t } from '@lingui/core/macro'
import type { InkName } from '@stillmine/tokens'
import {
  createContext,
  type FormEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
  useEffect,
  useRef,
  useState,
} from 'react'
import { ArrowLeft } from '../../icons.tsx'
import { Title, useReadTo } from '../frame.tsx'
import { Name } from '../name.tsx'
import { inkOf } from '../shape.ts'
import { LIES } from './lines.ts'
import '../swap/swap.css'
import './gate.css'

/** The colour while there's no address yet. */
const NOBODY: InkName = 'yellow'
/** By then the newest colour covers all of it. */
const COVERS = 1_700
/** The colour of the page before, for as long as the next one takes its place. */
let before: InkName | undefined
/** So far a finger goes before it's a slide and not a press. */
const SLID = 36

/** For a page somebody's link opened: what the wallet itself does is one slide further. */
export const Onward = createContext<(() => void) | undefined>(undefined)

/** A finger, or a mouse, that goes sideways: 1 is on, -1 is back. */
function useSlide(onSlide: ((by: 1 | -1) => void) | undefined) {
  const from = useRef<{ x: number; y: number }>(undefined)
  if (!onSlide) return undefined
  return {
    'data-slides': true,
    onPointerDown: (e: PointerEvent) => {
      from.current = { x: e.clientX, y: e.clientY }
    },
    onPointerUp: (e: PointerEvent) => {
      const [x, y] = [e.clientX - (from.current?.x ?? e.clientX), e.clientY - (from.current?.y ?? e.clientY)]
      from.current = undefined
      if (Math.abs(x) > SLID && Math.abs(x) > Math.abs(y))
        onSlide(x < 0 === (document.documentElement.dir !== 'rtl') ? 1 : -1)
    },
  }
}

/** What the whole page stands on. Another colour opens from behind the face, over the one before it. */
function Paint({ ink }: { ink: InkName }) {
  const [layers, setLayers] = useState(() =>
    [...(before && before !== ink ? [before] : []), ink].map((ink, n) => ({ ink, n })),
  )
  useEffect(() => {
    before = ink
    return () => {
      before = undefined
    }
  }, [ink])
  const last = layers.at(-1)
  if (last && last.ink !== ink) setLayers([...layers, { ink, n: last.n + 1 }])
  const many = layers.length
  useEffect(() => {
    if (many < 2) return
    const id = setTimeout(() => setLayers((all) => all.slice(-1)), COVERS)
    return () => clearTimeout(id)
  }, [many])
  return (
    <div className="gt-paint" aria-hidden="true">
      {layers.map((l) => (
        <div key={l.n} className="sc-light" data-ink={l.ink} data-on data-first={!l.n || undefined} />
      ))}
    </div>
  )
}

export function Gate({
  of,
  ink = of ? inkOf(of) : NOBODY,
  plain,
  unfolds,
  art,
  title = '',
  says,
  words,
  step,
  parts,
  onBack,
  onSlide,
  side,
  under,
  much,
  end,
  onSubmit,
  children,
  acts,
}: {
  /** Whose address it's about, and so which colour the page has. */
  of?: string | undefined
  ink?: InkName
  /** The page is white, or black in the dark, and only what's on it has the colour. */
  plain?: boolean
  /** It's the first thing they see, and it begins as our icon. */
  unfolds?: boolean | undefined
  art: ReactNode
  title?: string
  /** One sentence. What's in it can change while they read, so it's said out loud too. */
  says?: ReactNode
  /** In place of a title and a sentence, for a page whose words change. */
  words?: ReactNode
  /** Which part of a way this is. A new one starts at the top. */
  step?: string
  /** How many parts that way has, and which one this is, from zero. */
  parts?: { of: number; at: number } | undefined
  onBack?: (() => void) | undefined
  /** There's more before and after it, in a row. */
  onSlide?: ((by: 1 | -1) => void) | undefined
  /** Across from the way back. */
  side?: ReactNode
  /** Above what's said: whose it is. */
  under?: ReactNode
  /** There's a lot to read, so the picture takes less room. */
  much?: boolean
  /** Where what has to be read ends. */
  end?: Ref<HTMLSpanElement>
  /** Something is typed here, so Enter does what the button does. */
  onSubmit?: (e: FormEvent) => void
  children?: ReactNode
  /** What to press. It stays in sight. */
  acts?: ReactNode
}) {
  const page = useReadTo(step)
  // Our icon is yellow, and so is the picture a phone shows while it opens. It begins in that.
  const [begun, setBegun] = useState(!unfolds)
  useEffect(() => {
    const id = setTimeout(() => setBegun(true), LIES)
    return () => clearTimeout(id)
  }, [])
  const now = begun ? ink : 'yellow'
  /** It opens over a page of another colour, so its words wait for its own. */
  const [over, setOver] = useState(() => !!before && before !== now)
  const [was, setWas] = useState(now)
  if (was !== now) {
    setWas(now)
    // Words that change by themselves see to it themselves.
    if (!words) setOver(true)
  }
  const slides = useSlide(onSlide)
  const Work = onSubmit ? 'form' : 'div'
  return (
    <main
      ref={page}
      className="sc gt"
      data-ink={now}
      data-much={much || undefined}
      data-plain={plain || undefined}
      data-unfolds={unfolds || undefined}
      data-over={over || undefined}
    >
      {!plain && <Paint ink={now} />}
      <header className="sc-top gt-top">
        {onBack ? (
          <button type="button" className="sc-back" aria-label={t`Back`} onClick={onBack}>
            <ArrowLeft size={24} />
          </button>
        ) : (
          <Name />
        )}
        {side}
      </header>
      <div className="gt-main">
        <div className="gt-art" {...slides}>
          {art}
        </div>
        <Work className="gt-work" {...(onSubmit && { onSubmit, autoComplete: 'off' })}>
          {parts && parts.of > 1 && (
            <div
              className="gt-parts"
              role="progressbar"
              aria-label={t`Step ${parts.at + 1} of ${parts.of}`}
              aria-valuemin={1}
              aria-valuemax={parts.of}
              aria-valuenow={parts.at + 1}
            >
              {Array.from({ length: parts.of }, (_, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: they never change places
                <i key={i} data-is={i < parts.at ? 'done' : i === parts.at ? 'now' : undefined} />
              ))}
            </div>
          )}
          {under && <div className="gt-under">{under}</div>}
          {/* Words that only stand there slide too. A page that scrolls keeps the finger for that. */}
          <div key={step} className="gt-step" {...(words && slides)}>
            {words ?? <Title className="gt-title">{title}</Title>}
            {says && (
              <p className="gt-say" role="status">
                {says}
              </p>
            )}
            {children}
          </div>
          {end && <span ref={end} />}
          {acts && <div className="gt-go">{acts}</div>}
        </Work>
      </div>
    </main>
  )
}
