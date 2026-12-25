/** Where the wallet's pages stand, and what they share: the way back, the tabs, the small message. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import {
  createContext,
  type MouseEvent,
  type ReactNode,
  use,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { Link, useLocation } from 'wouter'
import {
  ArrowLeft,
  ChevronDown,
  ClockRewind,
  Home,
  HomeFilled,
  type Icon,
  Percent,
  QrCode,
  Repeat,
  XClose,
} from '../icons.tsx'
import { useSaved } from './bindings.tsx'
import { Brand } from './brand.tsx'
import { aboutMoney } from './draft.ts'
import { initial } from './pieces.tsx'

const Inside = createContext<HTMLElement | null>(null)
/** The box everything stays in, so money can fall through it and a drawer never leaves it. */
export const useInside = () => use(Inside)

/** Room for the tabs at the top, and for lists side by side. A phone on its side is wide too, but has no height for it. */
const WIDE = '(min-width: 820px) and (min-height: 481px)'
const onWide = (tell: () => void) => {
  const m = matchMedia(WIDE)
  m.addEventListener('change', tell)
  return () => m.removeEventListener('change', tell)
}
export const useWide = () => useSyncExternalStore(onWide, () => matchMedia(WIDE).matches)
export function Frame({ children }: { children: ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null)
  const stage = useRef<HTMLDivElement>(null)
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
    <div className="wl-stage" ref={stage}>
      <div className="wl" ref={setEl}>
        <Inside value={el}>{children}</Inside>
      </div>
    </div>
  )
}

/**
 * What a page keeps with itself, in the browser's own list of pages. A path alone is the page that opened it. Any other
 * word is a page's own, such as `on` or `check`, and stays as it is.
 */
function keeps(): Record<string, unknown> {
  const s: unknown = window.history.state
  return s && typeof s === 'object' ? { ...s } : isWord(s) || !s ? {} : { from: s }
}
const isWord = (s: unknown) => typeof s === 'string' && !s.startsWith('/')
const keep = (more: object) => {
  if (!isWord(window.history.state)) window.history.replaceState({ ...keeps(), ...more }, '')
}
/** Back, Forward and a reload find it as it was. Opening the page anew doesn't. */
export function useKept<T>(name: string, first: T): [T, (v: T) => void] {
  const [is, set] = useState<T>(() => (keeps()[name] as T | undefined) ?? first)
  return [is, (v) => [keep({ [name]: v }), set(v)]]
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

const reading = () => document.querySelector('.sc, .wl-page')
/** The tab they're on already only goes back to its top. Opened anew, it would forget what they picked there. */
const onlyUp = (e: MouseEvent) => {
  e.preventDefault()
  reading()?.scrollTo(0, 0)
}

/** Opens a page about one thing on this one. Back finds this one read to the same line. */
export function useOpen() {
  const [at, go] = useLocation()
  return (to: string, more?: object) => {
    keep({ read: reading()?.scrollTop })
    // `far`: this page was opened from one of ours too, so there's somewhere to go past it.
    go(to, { state: { ...more, from: at, ...(typeof keeps().from === 'string' && { far: true }) } })
  }
}
export function useFollow() {
  const open = useOpen()
  return (id: string) => open(`/payment/${id}`)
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
  return () => (named ? window.history.back() : go(otherwise, { state: as }))
}

/** Past the page before this one too, when what both were about is gone. */
export function useTwoBack(otherwise: string): () => void {
  const [, go] = useLocation()
  const [far] = useState(() => keeps().far === true)
  return () => (far ? window.history.go(-2) : go(otherwise, { replace: true }))
}

/** A page's name takes the focus, so a screen reader says where you are. */
export function Title({
  children,
  className = 'wl-title',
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

/** `back` is where the arrow goes. A page with tabs has none. `rest` is the object its name holds up. */
export function Page({
  title,
  back,
  rest,
  mark,
  end,
  out,
  children,
}: {
  title: string
  back?: string | (() => void)
  rest?: ReactNode
  /** Small, over the name: the coin a whole page is about. */
  mark?: ReactNode
  /** Across from the arrow, or from the title when there's no arrow. */
  end?: ReactNode
  /** Nothing of their wallet is in sight, so our name is. */
  out?: boolean
  children: ReactNode
}) {
  const arrow = <ArrowLeft size={24} />
  const head = back !== undefined || !!rest
  const page = useReadTo()
  return (
    <main ref={page} className="wl-page">
      {head && (
        <header className="wl-head">
          {typeof back === 'string' && (
            <Link href={back} aria-label={t`Back`} className="wl-back">
              {arrow}
            </Link>
          )}
          {typeof back === 'function' && (
            <button type="button" onClick={back} aria-label={t`Back`} className="wl-back">
              {arrow}
            </button>
          )}
          {out && back === undefined && <Brand />}
          {end}
        </header>
      )}
      {rest}
      {mark && <div className="wl-lead">{mark}</div>}
      {end && !head ? (
        <div className="flex items-center">
          <Title>{title}</Title>
          {end}
        </div>
      ) : (
        <Title>{title}</Title>
      )}
      {children}
    </main>
  )
}

/** While a page's own code comes: the way back, and a place for its name. A quick one never shows it. */
export function Opening({ back }: { back?: string }) {
  return (
    <main className="wl-page wl-opening" aria-busy>
      <header className="wl-head">
        {back ? (
          <Link href={back} aria-label={t`Back`} className="wl-back">
            <ArrowLeft size={24} />
          </Link>
        ) : (
          <Brand />
        )}
      </header>
      <span className="ghost" style={{ width: 168, height: 26 }} />
      <span className="ghost" style={{ width: 232, height: 16 }} />
    </main>
  )
}

const TABS: { to: string; name: string; Icon: Icon; On?: Icon }[] = [
  {
    to: '/',
    get name() {
      return t`Home`
    },
    Icon: Home,
    On: HomeFilled,
  },
  {
    to: '/swap',
    get name() {
      return t`Swap`
    },
    Icon: Repeat,
  },
  {
    to: '/earn',
    get name() {
      return t`Earn`
    },
    Icon: Percent,
  },
  {
    to: '/activity',
    get name() {
      return t`Activity`
    },
    Icon: ClockRewind,
  },
]

const Busy = () => (
  <span className="wl-busy">
    <span className="sr-only">
      <Trans>, something is on its way</Trans>
    </span>
  </span>
)

/** The tabs in a line, where there's room for them at the top. */
const Line = ({ busy }: { busy: boolean }) => {
  const [at] = useLocation()
  return (
    <nav className="sc-tabs" aria-label={t`Wallet`}>
      {TABS.map(({ to, name }) => (
        <Link
          key={to}
          href={to}
          aria-current={at === to ? 'page' : undefined}
          onClick={at === to ? onlyUp : undefined}
        >
          {name}
          {busy && to === '/activity' && <Busy />}
        </Link>
      ))}
    </nav>
  )
}

/** Whose wallet this is, the tabs when there's room, and a code to scan. The first line of Home, and of every tab on a computer. */
export function First({
  name,
  test,
  busy,
  onWallets,
}: {
  name: string
  test: boolean
  busy: boolean
  onWallets: () => void
}) {
  const { id } = useSaved()
  const [, go] = useLocation()
  return (
    <>
      <button type="button" className="sc-who" onClick={onWallets}>
        <span className="sc-face" aria-hidden="true">
          {initial(name)}
        </span>
        <span>{name}</span>
        <ChevronDown size={18} />
      </button>
      {useWide() && <Line busy={busy} />}
      <span className="sc-tools">
        {test && <Trans>Test money</Trans>}
        <button
          type="button"
          className="sc-back"
          aria-label={t`Scan a code`}
          onClick={() => [aboutMoney(id), go('/send', { state: 'scan' })]}
        >
          <QrCode size={24} />
        </button>
      </span>
    </>
  )
}

/** `busy` puts a dot on Activity while something is on its way. */
export function Tabs({ busy }: { busy: boolean }) {
  const [at] = useLocation()
  return (
    <nav className="wl-tabs" aria-label={t`Wallet`}>
      {TABS.map(({ to, name, Icon, On = Icon }) => {
        const here = at === to
        const Now = here ? On : Icon
        return (
          <Link
            key={to}
            href={to}
            aria-current={here ? 'page' : undefined}
            onClick={here ? onlyUp : undefined}
          >
            <Now size={24} />
            {name}
            {busy && to === '/activity' && <Busy />}
          </Link>
        )
      })}
    </nav>
  )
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
