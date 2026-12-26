/** The top of the page. The phone stays where it is, and what's said beside it changes as they scroll. */
import { t } from '@lingui/core/macro'
import { FIRST_NETWORK, NETWORKS } from '@stillmine/core/config'
import { day, ltr } from '@stillmine/core/say'
import { LinkExternal } from '@stillmine/ui/icons/few'
import {
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { Link } from 'wouter'
import { useMoment } from './moments.ts'
import { MOMENTS, Phone } from './phone.tsx'
import { amount, RECORD, real, recordOf, short, unbroken, useNow } from './real.ts'

const calm = matchMedia('(prefers-reduced-motion: reduce)')
const watchCalm = (f: () => void) => {
  calm.addEventListener('change', f)
  return () => calm.removeEventListener('change', f)
}
const LAST = MOMENTS.length - 1

/** One screen of the page for each step, and one more while the sheet comes over it. */
function useStep(page: RefObject<HTMLElement | null>) {
  const [step, setStep] = useState(0)
  const go = useCallback(
    (to: number) => {
      const el = page.current
      if (el)
        scrollTo({
          top: el.offsetTop + (el.offsetHeight / (LAST + 2)) * to,
          behavior: calm.matches ? 'auto' : 'smooth',
        })
    },
    [page],
  )
  useEffect(() => {
    const el = page.current
    if (!el) return
    const at = () => {
      const { top, height } = el.getBoundingClientRect()
      return Math.min(LAST, Math.max(0, Math.round((-top / height) * (LAST + 2))))
    }
    const read = () => setStep(at())
    // Reached with a keyboard, a part that isn't on screen comes to it.
    const reached = (e: FocusEvent) => {
      const part = (e.target as Element).closest<HTMLElement>('[data-part]')?.dataset.part
      if (part && Number(part) !== at()) go(Number(part))
    }
    read()
    addEventListener('scroll', read, { passive: true })
    addEventListener('resize', read)
    el.addEventListener('focusin', reached)
    return () => {
      removeEventListener('scroll', read)
      removeEventListener('resize', read)
      el.removeEventListener('focusin', reached)
    }
  }, [page, go])
  return [step, go] as const
}

/** The phone is as big as the room allows. On a narrow page it moves up under what's said, once that's shorter. */
function useRoom(stage: RefObject<HTMLElement | null>) {
  const [room, setRoom] = useState({ k: 0.8, up: 0 })
  useLayoutEffect(() => {
    const el = stage.current
    if (!el) return
    const measure = () => {
      const wide = matchMedia('(min-width: 1024px)').matches
      const k = wide
        ? Math.min(1, Math.max(0.56, (el.clientHeight - 100) / 868))
        : Math.min(0.95, (el.clientWidth - 48) / 414)
      const [first = 0, ...rest] = [...el.querySelectorAll<HTMLElement>('.fp-copy > section')].map(
        (s) => s.offsetHeight,
      )
      setRoom({ k, up: Math.min(0, Math.max(...rest) - first) })
    }
    measure()
    const watch = new ResizeObserver(measure)
    for (const s of [el, ...el.querySelectorAll('.fp-copy > section')]) watch.observe(s)
    return () => watch.disconnect()
  }, [stage])
  return room
}

/** The first moment starts when the words can be read, not while their letters are still on the way. */
function useLetters() {
  const [here, setHere] = useState(false)
  useEffect(() => {
    const late = setTimeout(() => setHere(true), 1_500)
    void document.fonts.ready.then(() => setHere(true))
    return () => clearTimeout(late)
  }, [])
  return here
}

/** The three jobs, from one to the next. */
const Verbs = ({ className, step, go }: { className: string; step: number; go: (to: number) => void }) => (
  <nav className={className} aria-label={t`What it does`}>
    {[t`Pay`, t`Swap`, t`Earn`].map((v, i) => (
      <button
        key={v}
        type="button"
        aria-current={step === i + 1 ? 'step' : undefined}
        onClick={() => go(i + 1)}
      >
        {v}
      </button>
    ))}
  </nav>
)

export function Stage() {
  const page = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const [step, go] = useStep(page)
  const { k, up } = useRoom(stage)
  const now = useNow()
  const letters = useLetters()
  const still = useSyncExternalStore(watchCalm, () => calm.matches)
  // Back at the top, the light is already on. They saw it come on before.
  const [seen, setSeen] = useState(false)
  if (step > 0 && !seen) setSeen(true)
  const moment = useMoment(MOMENTS[step] ?? MOMENTS[0], `${step} ${letters}`, still || (seen && step === 0))
  const lit = moment.lit && now.off
  const said: [title: string, text: string, link: string, hash: string][] = [
    [
      t`Pay anyone.`,
      t`Use a name, an address, an exchange or just a link. They don’t need a wallet first.`,
      t`See this payment on Stellar’s record`,
      real.pay.hash,
    ],
    [
      t`Swap in one go.`,
      t`You approve once. We add no fee, and a swap that fails costs you nothing.`,
      t`See this swap on Stellar’s record`,
      real.swap.hash,
    ],
    [
      t`Earn on dollars.`,
      t`Lend them and collect interest. The rate moves, and you can lose money.`,
      t`See this loan on Stellar’s record`,
      real.lend.hash,
    ],
  ]
  const part = (i: number) => ({ 'data-part': i, 'data-here': step === i || undefined })
  return (
    <section ref={page} className="fp-steps">
      <div
        ref={stage}
        className="fp-stage"
        data-lit={lit ? 'on' : 'off'}
        data-step={step}
        style={{ '--k': k, '--up': `${up}px` } as CSSProperties}
      >
        <span className="fp-light" aria-hidden="true" />
        <header className="fp-head">
          <span className="fp-name">Stillmine</span>
          <Start small hidden={step === 0} />
        </header>
        <div className="fp-grid">
          <div className="fp-copy">
            <section {...part(0)}>
              <h1>{unbroken(t`An everyday Stellar wallet that’s already quantum-safe.`)}</h1>
              <p>
                {t`Pay anyone, swap and earn. Keep the Stellar address you already have, or start fresh with your face or finger.`}
              </p>
              <div className="fp-start">
                <Start />
                <Away to={RECORD} narrow>{t`Check a real address`}</Away>
              </div>
              <small>
                {NETWORKS[FIRST_NETWORK].friendbot && <span>{t`Test money, for now.`}</span>}{' '}
                <span>{t`We never ask for your secret words on a website.`}</span>
              </small>
            </section>
            {said.map(([title, text, link, hash], i) => (
              <section key={hash} {...part(i + 1)}>
                <h2>{title}</h2>
                <p>{text}</p>
                <Away to={recordOf(hash)}>{link}</Away>
              </section>
            ))}
          </div>
          <Verbs className="fp-tabs" {...{ step, go }} />
          <Phone step={step} now={now} moment={moment} />
          <div className="fp-right">
            <section {...part(0)}>
              <h2>{t`Check it yourself`}</h2>
              <dl>
                <div>
                  <dt>{t`Address`}</dt>
                  <dd dir="ltr">{short}</dd>
                </div>
                <div>
                  <dt>{t`Holds`}</dt>
                  <dd>{ltr(`${amount(now.xlm)} XLM`)}</dd>
                </div>
                <div>
                  <dt>{t`Old key`}</dt>
                  <dd>{now.off ? t`Off since ${day(Date.parse(real.off.at))}` : t`Still on`}</dd>
                </div>
              </dl>
              <Away to={RECORD}>{t`See it on Stellar’s record`}</Away>
              <small>
                {now.live
                  ? t`Read from Stellar’s test network just now.`
                  : t`Read from Stellar’s test network on ${day(Date.parse(real.holds.at))}.`}
              </small>
            </section>
            {/* Not to be seen beside the first part, so whoever gets here with a keyboard is taken to the next. */}
            <div data-part={step || 1} data-here={step > 0 || undefined}>
              <Verbs className="fp-verbs" {...{ step, go }} />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/** Fetched as soon as somebody reaches for it, so it's there when they press. */
const ready = () => void import('../pages/wallet.tsx').catch(() => undefined)
export const Start = ({ small, hidden }: { small?: boolean; hidden?: boolean }) => (
  <Link
    href="/app"
    className="fp-button"
    data-small={small}
    data-hidden={hidden || undefined}
    tabIndex={hidden ? -1 : undefined}
    aria-hidden={hidden || undefined}
    onPointerEnter={ready}
    onFocus={ready}
  >
    {t`Start`}
  </Link>
)

/** Somebody else's website, beside this page. */
const Away = ({ to, narrow, children }: { to: string; narrow?: boolean; children: ReactNode }) => (
  <a className="fp-away" data-narrow={narrow} href={to} target="_blank" rel="noreferrer">
    <span>{children}</span>
    {/* It never stands on a line of its own. */}
    <span>
      {'\u2060\u00a0'}
      <LinkExternal size={18} />
    </span>
  </a>
)
