/** The wallet's one column, and what its pages share: the way back, the tabs, the drawer, the small message. */
import { Drawer } from '@base-ui/react/drawer'
import { createContext, type ReactNode, use, useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'wouter'
import { ArrowLeft, ClockRewind, Home, HomeFilled, type Icon, Percent, Repeat, XClose } from '../icons.tsx'

const Inside = createContext<HTMLElement | null>(null)
/** The box everything stays in, so money can fall through it and a drawer never leaves it. */
export const useInside = () => use(Inside)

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
  // biome-ignore lint/correctness/useExhaustiveDependencies: again whenever the words change
  useEffect(() => {
    // A page that asks one thing has already put the cursor in its answer.
    if (!document.activeElement?.matches('input, textarea')) h.current?.focus({ preventScroll: true })
  }, [children])
  return (
    <h1 ref={h} tabIndex={-1} className={className}>
      {children}
    </h1>
  )
}

/** `back` is where the arrow goes. A page with tabs has none. `mark` is the picture over its name. */
export function Page({
  title,
  back,
  mark,
  asks,
  end,
  children,
}: {
  title: string
  back?: string | (() => void)
  mark?: ReactNode
  /** The mark is a warning. */
  asks?: boolean
  /** Across from the arrow, or from the title when there's no arrow. */
  end?: ReactNode
  children: ReactNode
}) {
  const arrow = <ArrowLeft size={24} />
  const head = back !== undefined || !!mark
  return (
    <main className="wl-page">
      {head && (
        <header className="wl-head">
          {typeof back === 'string' && (
            <Link href={back} aria-label="Back" className="wl-back">
              {arrow}
            </Link>
          )}
          {typeof back === 'function' && (
            <button type="button" onClick={back} aria-label="Back" className="wl-back">
              {arrow}
            </button>
          )}
          {end}
        </header>
      )}
      {mark && (
        <span className="wl-badge mt-6" data-asks={asks || undefined}>
          {mark}
        </span>
      )}
      {end && !head ? (
        <div className="flex items-center">
          <Title>{title}</Title>
          {end}
        </div>
      ) : (
        <Title className={mark ? 'wl-title !mt-5' : undefined}>{title}</Title>
      )}
      {children}
    </main>
  )
}

const TABS: { to: string; name: string; Icon: Icon; On?: Icon }[] = [
  { to: '/', name: 'Home', Icon: Home, On: HomeFilled },
  { to: '/swap', name: 'Swap', Icon: Repeat },
  { to: '/earn', name: 'Earn', Icon: Percent },
  { to: '/activity', name: 'Activity', Icon: ClockRewind },
]

/** `busy` puts a dot on Activity while something is on its way. */
export function Tabs({ busy }: { busy: boolean }) {
  const [at] = useLocation()
  return (
    <nav className="wl-tabs" aria-label="Wallet">
      {TABS.map(({ to, name, Icon, On = Icon }) => {
        const here = at === to
        const Now = here ? On : Icon
        return (
          <Link key={to} href={to} aria-current={here ? 'page' : undefined}>
            <Now size={24} />
            {name}
            {busy && to === '/activity' && (
              <span className="wl-busy">
                <span className="sr-only">, something is on its way</span>
              </span>
            )}
          </Link>
        )
      })}
    </nav>
  )
}

/** The one drawer. `held` keeps it open while closing would lose something. */
export function Sheet({
  open,
  onClose,
  onClosed,
  held,
  children,
}: {
  open: boolean
  onClose: () => void
  /** After it has slid away, so what was inside doesn't vanish on the way down. */
  onClosed: () => void
  held?: boolean
  children: ReactNode
}) {
  const inside = useInside()
  if (!inside) return null
  return (
    <Drawer.Root
      open={open}
      onOpenChange={(next) => !next && !held && onClose()}
      onOpenChangeComplete={(now) => !now && onClosed()}
    >
      <Drawer.Portal container={inside}>
        <Drawer.Backdrop className="wl-dim" />
        <Drawer.Viewport className="wl-rail">
          <Drawer.Popup className="wl-sheet">
            <Drawer.Content>{children}</Drawer.Content>
            {!held && (
              <Drawer.Close className="wl-shut" aria-label="Close">
                <XClose size={22} />
              </Drawer.Close>
            )}
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  )
}

export const SheetTitle = ({ children }: { children: ReactNode }) => (
  <Drawer.Title className="wl-title">{children}</Drawer.Title>
)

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
    <button type="button" onClick={onClose} aria-label="Close this message">
      <XClose size={20} />
    </button>
  </div>
)
