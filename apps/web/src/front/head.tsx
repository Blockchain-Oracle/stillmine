/** The bar on top: whose page this is, where to get the wallet, its language and its light, and the way in. */
import { t } from '@lingui/core/macro'
import { DOCS } from '@stillmine/core/config/links'
import { LANGUAGES, language } from '@stillmine/core/say'
import { ChevronDown } from '@stillmine/ui/icons/few'
import { SPOKEN } from '@stillmine/ui/logos/flags/spoken'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link } from 'wouter'
import { Chip, Stellar } from './marks.tsx'
import { Start } from './start.tsx'
import { type Tab, tab } from './tab.ts'

export type Shown = 'phone' | 'web' | 'chrome' | 'iphone' | 'android'
const held = () => import('./held.tsx')
const panes = () => import('./panes.tsx')
const Held = lazy(held)
const Get = lazy(async () => ({ default: (await panes()).Get }))
const Languages = lazy(async () => ({ default: (await panes()).Languages }))
const Cord = lazy(() => import('./cord.tsx'))

type Pane = 'get' | 'speaks'
/** `home`: on a page that isn't the front page, its name leads there. */
export function Head({ home }: { home?: boolean }) {
  const hd = useRef<HTMLElement>(null)
  const drawn = useRef<Tab>(null)
  const from = useRef<HTMLElement>(null)
  const [open, setOpen] = useState<Pane>()
  // What was open last stays in it while it closes.
  const [last, setLast] = useState<Pane>('get')
  // The first picture waits for none of it. What it shows of the wallet isn't fetched before somebody reaches for it.
  const [ready, setReady] = useState(false)
  const [wanted, setWanted] = useState(false)
  const [at, setAt] = useState<Shown>('phone')
  useEffect(() => {
    const it = tab(hd.current as HTMLElement, (back) => {
      setOpen(undefined)
      if (back) from.current?.focus()
    })
    drawn.current = it
    setReady(true)
    return it.stop
  }, [])
  useEffect(() => drawn.current?.opens(!!open), [open])
  const want = () => {
    setWanted(true)
    held().catch(() => undefined)
  }
  const press = (it: Pane) => (e: { currentTarget: HTMLElement }) => {
    from.current = e.currentTarget
    if (it === 'get') {
      want()
      setAt('phone')
    }
    setLast(it)
    setOpen(open === it ? undefined : it)
  }
  const done = () => setOpen(undefined)
  const now = language()
  return (
    <header ref={hd} className="hd" data-ink="yellow">
      <svg className="hd-shape" aria-hidden="true">
        <path />
      </svg>
      <div className="hd-row">
        {home ? (
          <Link className="hd-name" href="/" aria-label="Stillmine">
            <Chip here />
            <b>Stillmine</b>
          </Link>
        ) : (
          <a className="hd-name" href="#top" aria-label="Stillmine">
            <Chip here />
            <b>Stillmine</b>
          </a>
        )}
        <span className="hd-on">
          {t({ message: 'on', comment: 'Before Stellar’s logo and name: on Stellar' })} <Stellar /> Stellar
        </span>
        <nav>
          <button
            type="button"
            className="hd-word"
            aria-expanded={open === 'get'}
            aria-controls="get"
            onClick={press('get')}
            onPointerEnter={want}
            onFocus={want}
          >
            <span className="wide">{t`Get Stillmine`}</span>
            <span className="thin">
              {t({ message: 'Get', comment: 'Short for Get Stillmine, on a phone' })}
            </span>
            <ChevronDown size={18} />
          </button>
          <Link className="hd-word wide" href="/demo">
            {t({ message: 'Demo', comment: 'The page with our video' })}
          </Link>
          <a className="hd-word wide" href={DOCS}>{t`Docs`}</a>
          <button
            type="button"
            className="hd-word hd-flag"
            aria-expanded={open === 'speaks'}
            aria-controls="speaks"
            aria-label={`${t`Language`}: ${LANGUAGES[now].name}`}
            onClick={press('speaks')}
          >
            <img className="flag" src={SPOKEN[now]} alt="" />
          </button>
          <Start small />
        </nav>
        <Suspense>{ready && <Cord />}</Suspense>
      </div>
      <div className="hd-get" inert={!open}>
        <div id="get" hidden={last !== 'get'}>
          <Suspense>
            {ready && (
              <Get at={at} setAt={setAt} done={done}>
                <Suspense>{wanted && <Held at={at} />}</Suspense>
              </Get>
            )}
          </Suspense>
        </div>
        <div id="speaks" hidden={last !== 'speaks'}>
          <Suspense>{ready && <Languages done={done} />}</Suspense>
        </div>
      </div>
    </header>
  )
}
