/** Where the wallet's pages stand, and what they share: the way back, the first line, the small message. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { holdsKey, holdsMoney } from '@stillmine/core/people/links'
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { useLocation } from 'wouter'
import { keepInk } from '../coming.tsx'
import { XClose } from '../icons.tsx'
import { goesOn } from './above.ts'
import { useWallet } from './bindings.tsx'
import { inkOf } from './face.tsx'

/**
 * A computer: the places stand in the first line, and what's opened stands beside the list. Under it, everything is as
 * on a phone, in one column. A phone on its side is wide too, but has no height for it.
 */
const WIDE = '(min-width: 960px) and (min-height: 481px)'
const onWide = (tell: () => void) => {
  const m = matchMedia(WIDE)
  m.addEventListener('change', tell)
  return () => m.removeEventListener('change', tell)
}
export const useWide = () => useSyncExternalStore(onWide, () => matchMedia(WIDE).matches)
export function Frame({ children }: { children: ReactNode }) {
  const stage = useRef<HTMLDivElement>(null)
  const { phase, wallet, visits, looking } = useWallet()
  const mine = (wallet ?? visits)?.owner
  const owner = mine ?? looking?.owner
  useEffect(() => {
    if (phase !== 'starting') keepInk(mine ? inkOf(mine) : undefined)
  }, [phase, mine])
  // An iPhone's keyboard covers the page instead of shrinking it, so the page makes room and its button stays in sight.
  useEffect(() => {
    const seen = window.visualViewport
    if (!seen) return
    const fit = () => {
      const covered = seen.scale === 1 && window.innerHeight - seen.height > 120
      if (!covered) return void stage.current?.style.removeProperty('--tall')
      stage.current?.style.setProperty('--tall', `${seen.height}px`)
      window.scrollTo(0, 0)
    }
    seen.addEventListener('resize', fit)
    return () => seen.removeEventListener('resize', fit)
  }, [])
  return (
    // Every page is in the colour of the wallet it's about. Before there's one, nothing on it is lit.
    <div className="wl-stage" ref={stage} data-ink={owner ? inkOf(owner) : 'teal'}>
      <div className="wl">{children}</div>
    </div>
  )
}

/**
 * What a page keeps with itself, in the browser's own list of pages. A path alone is the page that opened it. Any other
 * word is a page's own, such as `on` or `check`, and stays as it is.
 */
export function keeps(): Record<string, unknown> {
  const s: unknown = window.history.state
  return s && typeof s === 'object' ? { ...s } : isWord(s) || !s ? {} : { from: s }
}
const isWord = (s: unknown) => typeof s === 'string' && !s.startsWith('/')
export const keep = (more: object) => {
  if (!isWord(window.history.state)) window.history.replaceState({ ...keeps(), ...more }, '')
}
/** Back, Forward and a reload find it as it was. Opening the page anew doesn't. */
export function useKept<T>(name: string, first: T): [T, (v: T) => void] {
  const [is, set] = useState<T>(() => (keeps()[name] as T | undefined) ?? first)
  // The browser writes this down, and the popup does too. A pasted key or money link has no place there.
  const may = (v: T) => typeof v !== 'string' || !(holdsKey(v) || holdsMoney(v))
  return [is, (v) => [keep({ [name]: may(v) ? v : first }), set(v)]]
}
/** For the part of a page that scrolls. A new `step` starts at its top, and coming back finds it read to the same line. */
export function useReadTo(step?: string) {
  const page = useRef<HTMLElement>(null)
  const [came] = useState(() => ({ step, to: Number(keeps().read) || 0 }))
  useLayoutEffect(() => {
    page.current?.scrollTo(0, step === came.step ? came.to : 0)
  }, [step, came])
  return page
}

export const reading = () => document.querySelector('.sc')
/** The place they're on already only goes back to its top. Opened anew, it would forget what they picked there. */
export const onlyUp = () =>
  reading()?.scrollTo({ top: 0, behavior: matchMedia(STILL).matches ? 'auto' : 'smooth' })
const STILL = '(prefers-reduced-motion: reduce)'

/** Opens a page about one thing on this one. Back finds this one read to the same line. */
export function useOpen() {
  const [at, go] = useLocation()
  return (to: string, more?: object) => {
    keep({ read: reading()?.scrollTop })
    // `far`: this page was opened from one of ours too, so there's somewhere to go past it.
    const far = typeof keeps().from === 'string' && { far: true }
    go(to, { state: { ...more, from: at, ...far, ...goesOn(at) } })
  }
}
export function useFollow() {
  const open = useOpen()
  return (id: string) => open(`/payment/${id}`)
}

/** Escape closes this, wherever the focus is. A drawer in front of it closes first. */
export function useEscape(shut: (() => void) | undefined) {
  const now = useRef(shut)
  now.current = shut
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]'))
        now.current?.()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])
}

/** Ends when they leave this page. Given to whatever asks for a passkey, so that never outlives its page. */
export function useWhileHere(): () => AbortSignal {
  const here = useRef(new AbortController())
  useEffect(() => {
    if (here.current.signal.aborted) here.current = new AbortController()
    return () => here.current.abort()
  }, [])
  return () => here.current.signal
}

/** A button on another page opened this one for `what`. Only this once: Back, or a reload, finds the page as it is. */
export function useFor(what: string): boolean {
  const [is] = useState(() => window.history.state === what)
  useEffect(() => {
    if (is) window.history.replaceState(null, '')
  }, [is])
  return is
}

/**
 * Back to the page whose button opened this one, as they left it: what it keeps with itself is still there. That page
 * is named in this one's own state, alone or as its `from`. When nobody said, it's `otherwise`.
 */
export function useBack(otherwise = '/', as?: object): () => void {
  const [, go] = useLocation()
  const [named] = useState(() => typeof keeps().from === 'string')
  // In place of this one. Added to the list, it would lead back here, and round and round.
  return () => (named ? window.history.back() : go(otherwise, { state: as, replace: true }))
}

/** A page's name takes the focus, so a screen reader says where you are. */
export function Title({
  children,
  className = 'sc-title',
  long,
}: {
  children: string
  className?: string
  long?: boolean
}) {
  const h = useRef<HTMLHeadingElement>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: again whenever the words change
  useEffect(() => {
    // A page that asks one thing has already put the cursor in its answer.
    if (!document.activeElement?.matches('input, textarea')) h.current?.focus({ preventScroll: true })
  }, [children])
  return (
    <h1 ref={h} tabIndex={-1} className={className} data-long={long || undefined}>
      {children}
    </h1>
  )
}

export const Busy = () => (
  <span className="wl-busy">
    <span className="sr-only">
      <Trans>, something is on its way</Trans>
    </span>
  </span>
)

/** Read this far, the big number is out of sight: on a phone, and on a computer. */
const PAST = [108, 150]
/**
 * The first line of a place: whose wallet it is, and the way to everything else. It stays there while the page goes
 * under it. `page`: on Home, where it says how much they have once the big number is gone.
 */
export function Top({ page, children }: { page?: RefObject<HTMLElement | null>; children: ReactNode }) {
  const [far, setFar] = useState(0)
  const past = PAST[useWide() ? 1 : 0] as number
  const head = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = page?.current
    if (!el) return
    const read = () => {
      const field = el.querySelector<HTMLElement>('.sc-field')?.offsetHeight ?? 0
      const gone = field - (head.current?.offsetHeight ?? 0) - 14
      setFar(el.scrollTop > gone ? 3 : el.scrollTop > past ? 2 : el.scrollTop > 0 ? 1 : 0)
    }
    read()
    el.addEventListener('scroll', read, { passive: true })
    return () => el.removeEventListener('scroll', read)
  }, [page, past])
  return (
    <header ref={head} className="sc-top wl-top" data-far={page ? far : 3}>
      {children}
    </header>
  )
}

/** What a page shows the end of by itself. Nobody is told that a second time, over it. */
const shown = new Set<string>()
export const isShown = (id: string) => shown.has(id)
export function useShows(id?: string) {
  useEffect(() => {
    if (!id) return
    shown.add(id)
    return () => void shown.delete(id)
  }, [id])
}

export const Toast = ({
  children,
  onOpen,
  onClose,
}: {
  children: ReactNode
  onOpen: () => void
  onClose: () => void
}) => (
  <div className="wl-toast" role="status">
    <button type="button" onClick={onOpen}>
      {children}
    </button>
    <button type="button" onClick={onClose} aria-label={t`Close this message`}>
      <XClose size={20} />
    </button>
  </div>
)
