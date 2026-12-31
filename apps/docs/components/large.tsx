'use client'
import Link from 'next/link'
import {
  type CSSProperties,
  type PointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { inOf, Picture, sizeOf } from './picture'

type One = { name: string; alt: string; says: string }
type Opened = {
  title: string
  all: One[]
  first: number
  /** What was pressed: its picture grows into the large one, and goes back there. */
  from: HTMLElement
  /** The page about it, when that isn't this one. */
  page?: string
}

const NAMES = { web: 'Web', extension: 'Chrome', phone: 'Phone' }
const GROWS = { duration: 460, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)' } as const
/** Pulled down this far, the drawer closes. */
const FAR = 110
const isStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const isPhone = () => innerWidth < 768

/** The part of a picture that can be seen, as numbers for `inset()`: a card on the first page cuts its picture off. */
const seen = (shot: Element) => {
  const [whole, frame] = [shot.getBoundingClientRect(), shot.closest('figure')?.getBoundingClientRect()]
  return { whole, below: frame ? Math.max(0, 1 - frame.height / whole.height) * 100 : 0 }
}

/** What was pressed, and what belongs to it. */
function opened(target: Element): Opened | undefined {
  if (target.closest('dialog')) return
  const card = target.closest<HTMLAnchorElement>('a[data-large]')
  if (card) {
    const from = card.querySelector<HTMLElement>('.shot')
    if (!from) return
    const title = card.querySelector('b')?.textContent ?? ''
    const names = (card.dataset.large ?? '').split(' ')
    const all = names.map((name) => ({ name, says: '', alt: `${title}: ${NAMES[inOf(name) ?? 'phone']}` }))
    const first = Math.max(0, names.indexOf(from.dataset.shot ?? ''))
    return { title, all, first, from, page: card.pathname + card.hash }
  }
  const from = target.closest<HTMLElement>('button.shot')
  if (!from) return
  const group = [...(from.closest('[data-group]') ?? document).querySelectorAll<HTMLElement>('button.shot')]
  const mine = from.closest('[data-group]') ? group : [from]
  const all = mine.map((shot) => ({
    name: shot.dataset.shot ?? '',
    alt: shot.querySelector('img')?.alt ?? '',
    says: shot.closest('figure')?.querySelector('figcaption')?.textContent ?? '',
  }))
  const title = document.querySelector('article h1, main h1')?.textContent ?? ''
  return { title, all, first: mine.indexOf(from), from }
}

const Arrow = ({ to }: { to: 'left' | 'right' }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={to === 'left' ? 'M14.5 5.5 8 12l6.5 6.5' : 'M9.5 5.5 16 12l-6.5 6.5'} />
  </svg>
)

/**
 * Opens a picture large, with the others of its group left and right of it: a window on a laptop, a drawer on a
 * phone. One for the whole site. It listens for a press on `button.shot` and on a card with `data-large`.
 */
export function Large() {
  const [open, setOpen] = useState<Opened>()
  const [now, setNow] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  const row = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const press = (e: MouseEvent) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return
      const found = opened(e.target as Element)
      if (!found) return
      e.preventDefault()
      setNow(found.first)
      setOpen(found)
    }
    // Before Next's own links hear of it.
    document.addEventListener('click', press, true)
    return () => document.removeEventListener('click', press, true)
  }, [])

  const go = useCallback((to: number, how: ScrollBehavior = 'smooth') => {
    const [all, one] = [row.current, row.current?.children[to] as HTMLElement | undefined]
    if (!all || !one) return
    all.scrollTo({
      left: one.offsetLeft - (all.clientWidth - one.offsetWidth) / 2,
      behavior: isStill() ? 'instant' : how,
    })
  }, [])

  useLayoutEffect(() => {
    const box = dialog.current
    if (!box || !open) return
    box.showModal()
    go(open.first, 'instant')
    if (isStill()) return
    if (isPhone()) {
      box.animate([{ translate: '0 100%' }, { translate: '0 0' }], GROWS)
      return
    }
    const one = row.current?.children[open.first]?.querySelector('.shot')
    if (!one) return
    const { whole, below } = seen(open.from)
    const to = one.getBoundingClientRect()
    const size = whole.width / to.width
    const moves = one.animate(
      [
        {
          transformOrigin: '0 0',
          transform: `translate(${whole.x - to.x}px, ${whole.y - to.y}px) scale(${size})`,
          clipPath: `inset(0 0 ${below}% 0 round 18px)`,
        },
        { transformOrigin: '0 0', transform: 'none', clipPath: 'inset(0 round 18px)' },
      ],
      GROWS,
    )
    open.from.style.visibility = 'hidden'
    moves.finished.catch(() => {}).finally(() => open.from.style.removeProperty('visibility'))
  }, [open, go])

  const close = useCallback(() => {
    const box = dialog.current
    if (!box?.open) return
    const done = () => {
      box.close()
      setOpen(undefined)
    }
    if (isStill()) return done()
    const leaves = isPhone()
      ? box.animate({ translate: '0 100%' }, { duration: 240, easing: 'ease-in', fill: 'forwards' })
      : box.animate({ opacity: 0, scale: 0.97 }, { duration: 160, easing: 'ease-in', fill: 'forwards' })
    leaves.finished.then(() => {
      done()
      leaves.cancel()
    })
  }, [])

  /** The one in the middle is the one that's looked at. */
  const looks = () => {
    const all = row.current
    if (!all) return
    const middle = all.scrollLeft + all.clientWidth / 2
    const far = [...all.children].map((one) => {
      const { offsetLeft, offsetWidth } = one as HTMLElement
      return Math.abs(offsetLeft + offsetWidth / 2 - middle)
    })
    setNow(far.indexOf(Math.min(...far)))
  }

  /** A drawer goes down with the finger. */
  const pull = (e: PointerEvent<HTMLElement>) => {
    const box = dialog.current
    if (!box || !isPhone() || (e.target as Element).closest('a, button')) return
    const [from, bar] = [e.clientY, e.currentTarget]
    bar.setPointerCapture(e.pointerId)
    const by = (at: { clientY: number }) => Math.max(0, at.clientY - from)
    const moves = (at: globalThis.PointerEvent) => {
      box.style.translate = `0 ${by(at)}px`
    }
    const ends = (at: globalThis.PointerEvent) => {
      bar.removeEventListener('pointermove', moves)
      bar.removeEventListener('pointerup', ends)
      bar.removeEventListener('pointercancel', ends)
      const down = by(at)
      box.style.removeProperty('translate')
      if (at.type === 'pointerup' && down > FAR) return close()
      if (down && !isStill()) box.animate([{ translate: `0 ${down}px` }, { translate: '0 0' }], GROWS)
    }
    bar.addEventListener('pointermove', moves)
    bar.addEventListener('pointerup', ends)
    bar.addEventListener('pointercancel', ends)
  }

  if (!open) return null
  const { all, title, page } = open
  // Web, Chrome, Phone. Steps that are all on a phone are counted.
  const places = all.map(({ name }) => NAMES[inOf(name) ?? 'phone'])
  const isNamed = new Set(places).size === all.length
  const said = isNamed ? '' : all[now]?.says
  return (
    <dialog
      ref={dialog}
      className="large"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        // Beside a drawer is the page. Beside a large picture on a laptop is everything around it.
        const on = e.target as Element
        if (isPhone() ? on === e.currentTarget : !on.closest('.shot, header, footer')) close()
      }}
      onKeyDown={(e) => {
        const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
        if (!by) return
        e.preventDefault()
        go(Math.min(all.length - 1, Math.max(0, now + by)))
      }}
    >
      <header onPointerDown={pull}>
        <b>{title}</b>
        {page && (
          <Link href={page} onClick={close}>
            How it works
          </Link>
        )}
        <button type="button" onClick={close} aria-label="Close">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6.5 6.5 11 11m0-11-11 11" />
          </svg>
        </button>
      </header>
      <div className="row" ref={row} onScroll={looks}>
        {all.map(({ name, alt }, i) => (
          <figure
            key={name}
            data-now={i === now || undefined}
            style={{ '--r': sizeOf(name).width / sizeOf(name).height } as CSSProperties}
          >
            <button type="button" className="shot" data-in={inOf(name)} onClick={() => go(i)}>
              <Picture name={name} alt={alt} now={i === now} />
            </button>
          </figure>
        ))}
      </div>
      <footer>
        {said && <p>{said}</p>}
        {all.length > 1 && (
          <div>
            <button type="button" aria-label="Before" disabled={!now} onClick={() => go(now - 1)}>
              <Arrow to="left" />
            </button>
            {all.map(({ name }, i) => (
              <button key={name} type="button" aria-current={i === now} onClick={() => go(i)}>
                {isNamed ? places[i] : i + 1}
              </button>
            ))}
            <button
              type="button"
              aria-label="Next"
              disabled={now === all.length - 1}
              onClick={() => go(now + 1)}
            >
              <Arrow to="right" />
            </button>
          </div>
        )}
      </footer>
    </dialog>
  )
}
