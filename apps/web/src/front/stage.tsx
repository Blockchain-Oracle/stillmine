/**
 * What's inside. The phone runs the wallet itself, on our own address, and goes along with the list as the page is
 * scrolled. Pressed, it's theirs to try: everything in it works until a passkey is needed.
 */
import { t } from '@lingui/core/macro'
import type { Show } from '@stillmine/ui/guest'
import { isDark } from '@stillmine/ui/theme'
import {
  type CSSProperties,
  type PointerEvent,
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'
import { Away } from './away.tsx'
import { Flow } from './flow.tsx'
import { recordOf } from './real.ts'
import { calm } from './start.tsx'
import { type Verb, verbs } from './verbs.ts'

/** How much of a screen each of them is scrolled for. */
const EACH = 0.6

function useStep(page: RefObject<HTMLElement | null>, last: number) {
  const [step, setStep] = useState(0)
  const go = useCallback(
    (to: number) => {
      const el = page.current
      if (!el) return
      const top = el.getBoundingClientRect().top + scrollY + innerHeight * EACH * (to + 0.5)
      scrollTo({ top, behavior: calm() ? 'auto' : 'smooth' })
    },
    [page],
  )
  useEffect(() => {
    const read = () => {
      const top = page.current?.getBoundingClientRect().top ?? 0
      setStep(Math.min(last, Math.max(0, Math.floor(-top / (innerHeight * EACH)))))
    }
    read()
    addEventListener('scroll', read, { passive: true })
    addEventListener('resize', read)
    return () => {
      removeEventListener('scroll', read)
      removeEventListener('resize', read)
    }
  }, [page, last])
  return [step, go] as const
}

/** True from a little before it's in sight: the wallet is only fetched for whoever comes this far. */
function useNear(page: RefObject<HTMLElement | null>) {
  const [near, setNear] = useState(false)
  useEffect(() => {
    const el = page.current
    if (!el) return
    const watch = new IntersectionObserver(([e]) => e?.isIntersecting && setNear(true), { rootMargin: '60%' })
    watch.observe(el)
    return () => watch.disconnect()
  }, [page])
  return near
}

export function Stage({ at }: { at: RefObject<HTMLElement | null> }) {
  const all = verbs()
  const [step, go] = useStep(at, all.length - 1)
  const near = useNear(at)
  const now = all[step] ?? (all[0] as Verb)
  return (
    <section
      ref={at}
      className="st"
      style={{ '--steps': all.length, '--each': EACH } as CSSProperties}
      aria-label={t`What it does`}
    >
      <div className="st-stage">
        <ol className="st-list">
          {all.map((v, i) => (
            <li key={v.name} data-now={i === step || undefined}>
              <button type="button" aria-current={i === step ? 'step' : undefined} onClick={() => go(i)}>
                {v.name}
              </button>
              <div className="st-more" inert={i !== step}>
                <div>
                  <p>{v.says}</p>
                  {v.hash ? (
                    <Away to={recordOf(v.hash)}>{t`See a real one on Stellar’s record`}</Away>
                  ) : (
                    <span className="st-gap" />
                  )}
                </div>
              </div>
            </li>
          ))}
        </ol>
        <div className="st-art">
          <Flow ends={now.ends} name={now.name} />
          <Phone show={now.show} near={near} />
        </div>
        {/* On a phone the whole screen is better than a small one inside it. */}
        <a className="fr-button st-try" href={`/try${now.show.at}`}>
          {t`Try it`}
        </a>
      </div>
    </section>
  )
}

/** What was pressed to wake it is pressed in it too, so nobody has to press twice. */
function pressIn(frame: HTMLIFrameElement, e: PointerEvent) {
  const { left, top, width } = frame.getBoundingClientRect()
  const by = frame.offsetWidth / width
  // Nothing can be found in it for as long as it doesn't listen.
  frame.inert = false
  const hit = frame.contentDocument?.elementFromPoint((e.clientX - left) * by, (e.clientY - top) * by)
  hit?.closest<HTMLElement>('button, a, summary, [role="switch"]')?.click()
}

function Phone({ show, near }: { show: Show; near: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [here, setHere] = useState(false)
  /** Its own first picture is there, so it's shown from then on. */
  const [drawn, setDrawn] = useState(false)
  /** They're trying it, so it hears the mouse and the keys. */
  const [tries, setTries] = useState(false)
  const says = JSON.stringify(show)
  const [last, setLast] = useState(says)
  if (last !== says) {
    setLast(says)
    setTries(false)
  }
  useEffect(() => {
    const heard = (e: MessageEvent) => {
      if (e.source === frame.current?.contentWindow && e.data === 'stillmine-here') setHere(true)
    }
    addEventListener('message', heard)
    return () => removeEventListener('message', heard)
  }, [])
  const tell = useCallback((s: Show) => {
    frame.current?.contentWindow?.postMessage(s, location.origin)
  }, [])
  useEffect(() => {
    // A page that's scrolled past isn't opened first.
    const id = here && setTimeout(() => tell(JSON.parse(says)), 140)
    return () => clearTimeout(id || undefined)
  }, [here, says, tell])
  useEffect(() => {
    if (!here) return
    const wears = () => tell({ theme: isDark() ? 'dark' : 'light' })
    wears()
    const watch = new MutationObserver(wears)
    watch.observe(document.documentElement, { attributeFilter: ['data-theme'] })
    return () => watch.disconnect()
  }, [here, tell])
  // Anywhere else on the page, and it's part of the page again.
  useEffect(() => {
    if (!tries) return
    const away = () => setTries(false)
    addEventListener('pointerdown', away)
    return () => removeEventListener('pointerdown', away)
  }, [tries])
  return (
    <div className="ph" data-tries={tries || undefined}>
      <div className="ph-body">
        {near && (
          <iframe
            ref={frame}
            src="/try"
            title={t`The wallet, on an address of ours`}
            inert={!tries}
            data-here={drawn || undefined}
            onLoad={() => setDrawn(true)}
          />
        )}
      </div>
      {!tries && (
        <button
          type="button"
          className="ph-try"
          disabled={!here}
          onPointerUp={(e) => {
            setTries(true)
            if (frame.current) pressIn(frame.current, e)
          }}
          onClick={() => setTries(true)}
        >
          <span>{t`Press to try it`}</span>
        </button>
      )}
    </div>
  )
}
