/** Where the wallet's pages stand, and what they share: the way back, the tabs, the small message. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { createContext, type ReactNode, use, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Link, useLocation } from 'wouter'
import {
  ArrowLeft,
  ChevronDown,
  ClockRewind,
  Home,
  HomeFilled,
  type Icon,
  Percent,
  Repeat,
  XClose,
} from '../icons.tsx'
import { Brand } from './brand.tsx'

const Inside = createContext<HTMLElement | null>(null)
/** The box everything stays in, so money can fall through it and a drawer never leaves it. */
export const useInside = () => use(Inside)

/** Room for what they have and what they do, side by side. A phone on its side is wide too, but has no height for it. */
const WIDE = '(min-width: 760px) and (min-height: 481px)'
const onWide = (tell: () => void) => {
  const m = matchMedia(WIDE)
  m.addEventListener('change', tell)
  return () => m.removeEventListener('change', tell)
}
export const useWide = () => useSyncExternalStore(onWide, () => matchMedia(WIDE).matches)
/** `beside`: the page is in the panel. `quiet`: nobody asked for it, so it doesn't take the focus. */
const Panel = createContext<{ beside?: boolean; quiet?: boolean }>({})
export const usePanel = () => use(Panel)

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

/** A page's name takes the focus, so a screen reader says where you are. */
export function Title({ children, className = 'wl-title' }: { children: string; className?: string }) {
  const h = useRef<HTMLHeadingElement>(null)
  const { quiet } = usePanel()
  // biome-ignore lint/correctness/useExhaustiveDependencies: again whenever the words change
  useEffect(() => {
    // A page that asks one thing has already put the cursor in its answer.
    if (!quiet && !document.activeElement?.matches('input, textarea'))
      h.current?.focus({ preventScroll: true })
  }, [children])
  return (
    <h1 ref={h} tabIndex={-1} className={className}>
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
  // What they have is the page. What's beside it is not a second one.
  const Tag = usePanel().beside ? 'section' : 'main'
  return (
    <Tag className="wl-page">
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
    </Tag>
  )
}

/** While a page's own code comes: the way back, and a place for its name. A quick one never shows it. */
export function Opening({ back }: { back?: string }) {
  const Tag = usePanel().beside ? 'section' : 'main'
  return (
    <Tag className="wl-page wl-opening" aria-busy>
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
    </Tag>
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

/**
 * Wide: what they have on the left, which stays in sight, and what they're doing on the right. `quiet`: nothing was
 * opened, so the right holds what's there anyway.
 */
export const Beside = ({
  name,
  test,
  busy,
  place,
  onWallets,
  have,
  children,
  quiet,
}: {
  /** The wallet's name. */
  name: string
  test: boolean
  busy: boolean
  /** The tab on the left. */
  place: string
  onWallets: () => void
  have: ReactNode
  children: ReactNode
  quiet: boolean
}) => (
  <>
    <header className="wl-bar">
      <Link href="/" aria-label="Stillmine">
        <Brand />
      </Link>
      <nav aria-label={t`Wallet`}>
        {TABS.map(({ to, name }) => (
          <Link key={to} href={to} aria-current={place === to ? 'page' : undefined}>
            {name}
            {busy && to === '/activity' && <Busy />}
          </Link>
        ))}
      </nav>
      {test && (
        <span className="wl-net">
          <Trans>Test money</Trans>
        </span>
      )}
      <button type="button" className="wl-who" onClick={onWallets}>
        <span>{name}</span> <ChevronDown size={16} />
      </button>
    </header>
    <div className="wl-cols">
      <div className="wl-have">{have}</div>
      <aside
        className="wl-panel"
        data-quiet={quiet || undefined}
        aria-label={quiet ? t`Your address` : t`What you’re doing`}
      >
        <Panel value={{ beside: true, quiet }}>{children}</Panel>
      </aside>
    </div>
  </>
)

/** `busy` puts a dot on Activity while something is on its way. */
export function Tabs({ busy }: { busy: boolean }) {
  const [at] = useLocation()
  return (
    <nav className="wl-tabs" aria-label={t`Wallet`}>
      {TABS.map(({ to, name, Icon, On = Icon }) => {
        const here = at === to
        const Now = here ? On : Icon
        return (
          <Link key={to} href={to} aria-current={here ? 'page' : undefined}>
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
