/**
 * Two phones held together, by the hands that hold them. It listens while the app is open on Home, on Pay or on their
 * code, so it comes up by itself when somebody's phone comes close. A touch never pays: whoever pays sees who it is,
 * then checks the payment and slides, in a drawer over the two hands (`paying.tsx`).
 */
import { t } from '@lingui/core/macro'
import { accountOf } from '@stillmine/core/address'
import { USDC } from '@stillmine/core/config'
import { toUnits } from '@stillmine/core/money'
import { toPage } from '@stillmine/core/people/make-link'
import { meant } from '@stillmine/core/people/typed'
import { ltr } from '@stillmine/core/say'
import { short } from '@stillmine/core/words'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { Close } from '../../icons/bold-more.tsx'
import { Button } from '../../parts.tsx'
import { type Touching, useAroundWallet, useCalled, useSaved } from '../bindings.tsx'
import { Face, INKS, inkOf } from '../face.tsx'
import { openAsk, site } from '../link.ts'
import { line } from '../name.tsx'
import { codeOf, exact, Logo } from '../pieces.tsx'
import { TextButton } from '../pieces-more.tsx'
import { type Whose, whoseFor } from '../viewfinder.tsx'
import { type Coming, MARK, sizeOf, startComing, TILT } from './coming.ts'
import { Back, Front } from './hands.tsx'
import { Android } from './meets.tsx'
import { type Gives, letGo, type Sum, useWants } from './open.ts'
import { type Asks, Paying } from './paying.tsx'
import './touch.css'

/** Milliseconds: long enough to see that both phones show the same picture. Then a moment until the next touch counts. */
const [MET, GIVEN, WRONG, RESTS] = [1_900, 2_600, 3_000, 4_000]
/** Milliseconds a drawer takes to go. */
const LEAVES = 300
/** Metres: this near, somebody means it. Further than that, they were only sitting beside each other. */
const [COMES, GOES] = [0.3, 0.7]
/** This phone has done it before, so it may look for others by itself. An iPhone asks its owner once, at the button. */
const KNOWN = 'stillmine-touch'

type Now =
  | { is: 'waits' | 'wrong' | 'refused' | 'given' }
  | { is: 'near'; far: number }
  /** Both have the app open, and nobody has said yet who pays. Then one has: us, or them. */
  | { is: 'beside' | 'asks' | 'wanted' }
  | { is: 'met'; text: string; whose: Whose }
/** They're already together. What they do with their phones now doesn't matter any more. */
const TOGETHER = /^(beside|asks|wanted|met|given)$/
/** It takes both phones, so it's over as soon as one of them stops listening. */
const BOTH = /^(near|beside|asks|wanted)$/

/** `at`: the page they're on. */
export default function Beside({ at }: { at: string }) {
  const { touch } = useAroundWallet()
  const { owner, network } = useSaved()
  const called = useCalled()
  const { gives, asked } = useWants()
  const [, go] = useLocation()
  const [now, show] = useState<Now>({ is: 'waits' })
  const [came, comes] = useState(false)
  // The other phone says that they touched once, and how far it is many times a second. So what was said is kept here
  // at once: until the page has drawn it, the next distance would take its place.
  const said = useRef<{ now: Now; came: boolean }>({ now: { is: 'waits' }, came: false })
  const setNow = useCallback((now: Now) => {
    said.current.now = now
    show(now)
  }, [])
  const setCame = useCallback((came: boolean) => {
    said.current.came = came
    comes(came)
  }, [])
  const [rests, setRests] = useState(false)
  /** The colour of the wallet on the other phone, once it has said so. */
  const [ink, setInk] = useState<string>()
  const [can, setCan] = useState(() => touch?.can())
  const [known, setKnown] = useState(
    () => can?.by === 'backs' || !!asked || localStorage.getItem(KNOWN) === 'yes',
  )
  /** What they're about to pay: read while they still look at the hands, then open, then on its way out. */
  const [pay, setPay] = useState<{ link: Asks; is: 'read' | 'open' | 'over'; went?: boolean }>()
  const listens =
    !rests && pay?.is !== 'open' && (!!asked || (known && (!!gives || at === '/' || at === '/send')))
  const shows = !!asked || came
  const pays = asked?.pays ?? at === '/send'
  const link = gives?.link
  const mine = INKS.indexOf(inkOf(owner))
  const talk = useRef<Touching>(undefined)

  const learn = useCallback((is: boolean) => {
    localStorage.setItem(KNOWN, is ? 'yes' : 'no')
    setKnown(is)
  }, [])
  /** Between two people, on this network. Anything else goes to the page a link opens. */
  const simple = ({ ask, signed }: Asks) =>
    !signed && (!ask.network || ask.network === network) && accountOf(ask.to) !== owner
  const is = useRef({ pays, asked: !!asked, called, simple })
  is.current = { pays, asked: !!asked, called, simple }
  const pressed = !!asked
  const start = useCallback(
    () =>
      touch?.start({ gives: link, ink: mine, asked: pressed }, (what) => {
        const { asked, called, simple } = is.current
        const { now, came } = said.current
        const shows = asked || came
        const together = TOGETHER.test(now.is)
        switch (what.is) {
          case 'near':
            setInk(INKS[what.ink])
            if (asked) learn(true)
            if (together || (!shows && what.far > COMES)) return
            if (!asked && what.far > GOES) return setCame(false)
            setCame(true)
            return setNow({ is: 'near', far: what.far })
          case 'alone':
            if (together) return
            if (!asked) setCame(false)
            return setNow({ is: 'waits' })
          case 'beside':
            if (together) return
            setCame(true)
            if (!is.current.pays) return setNow({ is: 'beside' })
            talk.current?.wants()
            return setNow({ is: 'asks' })
          case 'wanted':
            if (now.is === 'given') return
            setCame(true)
            return setNow({ is: 'wanted' })
          case 'gone':
            if (now.is !== 'beside' && now.is !== 'asks' && now.is !== 'wanted') return
            if (!asked) setCame(false)
            return setNow({ is: 'waits' })
          case 'given':
            setCame(true)
            return setNow({ is: 'given' })
          case 'got': {
            if (now.is === 'met') return
            const whose = whoseFor(what.text, called)
            if (whose) setCame(true)
            else if (!shows) return
            const is = meant(what.text)
            const link = is.is === 'link' && is.link.kind === 'ask' ? is.link : undefined
            if (link && simple(link)) setPay({ link, is: 'read' })
            return setNow(whose ? { is: 'met', text: what.text, whose } : { is: 'wrong' })
          }
          case 'refused':
            learn(false)
        }
        if (asked) setNow({ is: what.is })
      }),
    [touch, link, mine, pressed, learn, setNow, setCame],
  )
  // Only while the app is in front of them. Away from it, or closed, a touch finds nothing.
  useEffect(() => {
    const end = () => {
      talk.current?.end(false)
      talk.current = undefined
      // The other phone has closed its page by now. Back here, they find each other again from the start.
      if (!BOTH.test(said.current.now.is)) return
      if (!is.current.asked) setCame(false)
      setNow({ is: 'waits' })
    }
    const run = () => {
      end()
      // They may have just switched it on in the phone's settings.
      const can = touch?.can()
      setCan(can)
      if (listens && can?.on && !document.hidden) talk.current = start()
    }
    run()
    document.addEventListener('visibilitychange', run)
    return () => {
      document.removeEventListener('visibilitychange', run)
      end()
    }
  }, [touch, listens, start, setNow, setCame])

  const close = useCallback(() => {
    // The phones may well stay side by side, and then it doesn't come up again.
    talk.current?.end(true)
    talk.current = undefined
    letGo()
    setCame(false)
    setNow({ is: 'waits' })
    setInk(undefined)
    setRests(true)
    setPay((p) => p && { ...p, is: 'over' })
  }, [setNow, setCame])
  useEffect(() => {
    if (pay?.is !== 'over') return
    const id = setTimeout(() => setPay(undefined), LEAVES)
    return () => clearTimeout(id)
  }, [pay])
  // Something in the drawer took them to another page.
  const from = useRef(at)
  useEffect(() => {
    if (from.current === at) return
    from.current = at
    if (pay?.is === 'open') close()
  }, [at, pay, close])
  useEffect(() => {
    if (!rests) return
    const id = setTimeout(() => setRests(false), asked ? 0 : RESTS)
    return () => clearTimeout(id)
  }, [rests, asked])
  useEffect(() => {
    if (now.is !== 'wrong' && now.is !== 'met' && now.is !== 'given') return
    if (pay && pay.is !== 'read') return
    const id = setTimeout(
      () => {
        if (now.is === 'wrong') return setNow({ is: 'waits' })
        if (pay && now.is === 'met') {
          talk.current?.end(true)
          talk.current = undefined
          return setPay({ ...pay, is: 'open' })
        }
        close()
        if (now.is !== 'met') return
        const is = meant(now.text)
        if (is.is === 'link') openAsk(is.link)
      },
      now.is === 'wrong' ? WRONG : now.is === 'met' ? MET : GIVEN,
    )
    return () => clearTimeout(id)
  }, [now, pay, close, setNow])

  if (!touch || !can || !(shows || pay)) return null
  const { onCode } = asked ?? {}
  const wants = pay?.link.ask
  const hands = shows && (
    <Page
      {...{ now, can, gives, ink, pays }}
      went={!!pay?.went}
      asks={
        wants?.amount
          ? {
              coin: wants.coin ?? 'native',
              sum: ltr(`${exact(toUnits(wants.amount))}\u00a0${codeOf(wants.coin)}`),
            }
          : gives?.asks
      }
      onClose={close}
      onCode={() => {
        close()
        if (onCode) onCode()
        else if (!gives) go('/send', { state: 'scan' })
      }}
      onPay={() => {
        talk.current?.wants()
        setNow({ is: 'asks' })
      }}
      onPaid={() => talk.current?.give(toPage(site, { to: owner, network }))}
      onRead={() => touch.read(t`Hold the top of this iPhone to the back of their phone.`)}
      onSettings={() => touch.settings(now.is === 'refused')}
      onAsk={() => {
        close()
        go('/receive/ask', { replace: true, state: window.history.state })
      }}
    />
  )
  return (
    <>
      {hands}
      {pay && (
        <Paying
          key={pay.link.ask.to}
          link={pay.link}
          open={pay.is === 'open'}
          onArrived={() => setPay((p) => p && { ...p, went: true })}
          onClose={(paid) => {
            close()
            if (paid && at !== '/') go('/')
          }}
        />
      )}
    </>
  )
}

interface Shown {
  now: Now
  can: { by: 'tops' | 'backs'; tags: boolean; on: boolean }
  gives: Gives | undefined
  /** How much, if whoever is paid has said so. */
  asks: Sum | undefined
  ink: string | undefined
  pays: boolean
  /** Stellar has the payment, so the money is on their phone now. */
  went: boolean
  onClose: () => void
  onCode: () => void
  onPay: () => void
  onPaid: () => void
  onRead: () => void
  onSettings: () => void
  onAsk: () => void
}
function Page({ now, can, gives, asks, ink, pays, went, ...does }: Shown) {
  const { owner, name } = useSaved()
  const box = useRef<HTMLDialogElement>(null)
  const [page, setPage] = useState<{ w: number; h: number }>()
  /** They said the other one is an Android phone, so it's shown from its back. */
  const [android, setAndroid] = useState(false)
  const backs = can.by === 'backs' || android
  const els = useRef<Record<string, HTMLElement | SVGPathElement | null>>({})
  const [at] = useState(() => {
    const held = [...HELD, ...LIGHTS, ...WAVES].map((k) => [
      k,
      (el: HTMLElement | SVGPathElement | null) => {
        els.current[k] = el
      },
    ])
    const by = Object.fromEntries(held) as Record<string, (el: HTMLElement | SVGPathElement | null) => void>
    return (k: string) => by[k]
  })
  const moving = useRef<Coming>(undefined)
  const { onClose } = does

  useLayoutEffect(() => {
    if (!box.current?.open) box.current?.showModal()
    const measure = () => {
      const at = box.current?.getBoundingClientRect()
      if (at?.width) setPage({ w: at.width, h: at.height })
    }
    // A phone knows how large it is only once it has been drawn.
    const id = requestAnimationFrame(measure)
    window.addEventListener('resize', measure)
    return () => {
      cancelAnimationFrame(id)
      window.removeEventListener('resize', measure)
    }
  }, [])

  const size = page ? sizeOf(page) : 0
  /** We're the one who's paid, and said how much. */
  const hands = !!gives?.asks
  /** So the money comes to us. */
  const takes = !!gives
  const face = Math.round(84 * size)
  useEffect(() => {
    if (!page) return
    const el = (k: string) => (els.current[k] ?? null) as HTMLElement | null
    const path = (k: string) => (els.current[k] ?? null) as SVGPathElement | null
    const it = startComing(
      page,
      () => ({
        ...{ mine: el('mine'), theirs: el('theirs'), myFace: el('my-face'), theirFace: el('their-face') },
        ...{ mark: el('mark'), sum: el('sum'), face: Math.round(84 * sizeOf(page)) },
        ...{ coin: el('coin'), sides: [el('heads'), el('tails')] },
        lights: LIGHTS.map((k) => path(k)),
        waves: WAVES.map((k) => path(k)),
      }),
      {
        ...{ backs, asks: hands, pays: !takes },
        still: matchMedia('(prefers-reduced-motion: reduce)').matches,
      },
    )
    moving.current = it
    return () => it.end()
  }, [page, backs, hands, takes])

  const together = TOGETHER.test(now.is)
  // Before anybody has said who pays, the coin goes back and forth. Then it stays with whoever does.
  const [by, knocks] =
    now.is === 'beside'
      ? (['either', true] as const)
      : now.is === 'wanted' || now.is === 'given'
        ? (['theirs', true] as const)
        : ([takes || went ? 'theirs' : 'mine', now.is === 'asks'] as const)
  // biome-ignore lint/correctness/useExhaustiveDependencies: said again to whatever was started anew
  useEffect(() => moving.current?.holds(by, knocks), [by, knocks, page, backs, hands])
  const far = now.is === 'near' ? now.far : undefined
  useEffect(() => {
    if (!page) return
    if (together) {
      navigator.vibrate?.([14, 60, 22])
      moving.current?.meet()
    } else moving.current?.part()
  }, [page, together])
  useEffect(() => moving.current?.near(far), [far])

  const off = !can.on
  const refused = now.is === 'refused'
  const met = now.is === 'met' ? now.whose : undefined
  const mine = inkOf(owner)
  const theirs = met?.of ? inkOf(met.of) : ink
  const ours = { of: owner, name }
  /** Whoever is paid stands on their own phone in both drawings, without the name we have for them: it's compared. */
  const mineFace = now.is === 'given' ? { of: owner } : ours
  const [title, text] = off
    ? [t`NFC is off`, t`Turn it on, and hold the phones together.`]
    : refused
      ? [t`It can’t see other phones`, t`Allow Local Network and Nearby Interactions for Stillmine.`]
      : says(now, { gives, pays, byTops: can.by === 'tops' })
  const paidButton = <Button onClick={does.onPaid}>{t`Get paid`}</Button>
  return (
    <dialog
      ref={box}
      className="tc"
      aria-labelledby="tc-title"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      {page && (
        <div className="tc-scene" aria-hidden="true">
          <Over {...page}>
            {LIGHTS.map((k, i) => (
              <path key={k} ref={at(k)} className="tc-light" data-ink={i === 1 ? mine : (theirs ?? mine)} />
            ))}
          </Over>
          <div ref={at('theirs')} className="tc-hand">
            {backs ? (
              <Back size={size} ink={theirs} turned={TILT + 180} />
            ) : (
              <Front size={size} ink={theirs} />
            )}
          </div>
          <div ref={at('mine')} className="tc-hand">
            <Front size={size} ink={mine} />
          </div>
          <Over {...page}>
            {WAVES.map((k, i) => (
              <path key={k} ref={at(k)} className="tc-wave" data-ink={i < 3 ? mine : theirs} />
            ))}
          </Over>
          {!backs && (
            <span ref={at('their-face')} className="tc-face">
              {met?.of && <Face of={met.of} size={face} />}
            </span>
          )}
          <span ref={at('my-face')} className="tc-face">
            <Face {...mineFace} size={face} />
          </span>
          <span ref={at('mark')} className="tc-mark" style={{ width: MARK, height: MARK }}>
            <svg width={MARK} height={MARK} viewBox="0 0 64 64" aria-hidden="true">
              <circle cx="32" cy="32" r="31" />
              <path data-ink={theirs} d={line(-0.24)} />
              <path data-ink={mine} d={line(0.24)} />
              {/* They lie in each other, as rings do: at every other place theirs goes over ours. */}
              <path data-ink={theirs} d={OVER} />
            </svg>
          </span>
          {asks ? (
            <span ref={at('sum')} className="tc-sum">
              <Logo id={asks.coin} code={codeOf(asks.coin)} />
              {asks.sum}
            </span>
          ) : (
            <span ref={at('coin')} className="tc-coin">
              <span ref={at('heads')}>
                <Logo id="native" code="XLM" />
              </span>
              <span ref={at('tails')}>
                <Logo id={USDC.testnet} code="USDC" />
              </span>
            </span>
          )}
        </div>
      )}
      <header>
        <button type="button" aria-label={t`Close`} onClick={onClose}>
          <Close size={20} />
        </button>
      </header>
      <div className="tc-says" role="status">
        <h2 id="tc-title">{met ? met.name : title}</h2>
        {(met ? met.more : text) && (
          <p data-counts={far !== undefined || undefined}>{met ? met.more : text}</p>
        )}
        {/* Both phones say it, so nobody is paid who only happened to be near. */}
        {(now.is === 'given' || met?.of) && (
          <p className="tc-ends">
            {met ? t`Both phones show this picture.` : <bdi>{short(owner)}</bdi>}
            {!met && gives?.asks && ` · ${gives.asks.sum}`}
          </p>
        )}
      </div>
      <footer>
        {off || refused ? (
          <Button onClick={does.onSettings}>{t`Open settings`}</Button>
        ) : now.is === 'beside' ? (
          <div className="sc-two">
            <Button quiet onClick={does.onPay}>{t`Pay`}</Button>
            {paidButton}
          </div>
        ) : now.is === 'wanted' ? (
          paidButton
        ) : gives ? (
          // It can be said here too, for whoever came straight to the hands.
          !together && !gives.asks && <Button quiet onClick={does.onAsk}>{t`Ask for an amount`}</Button>
        ) : (
          !together &&
          can.tags && (
            <Button
              quiet
              onClick={() => {
                setAndroid(true)
                does.onRead()
              }}
            >
              <Android size={24} />
              {t`Theirs is an Android phone`}
            </Button>
          )
        )}
        {now.is === 'wanted' ? (
          <TextButton onClick={onClose}>{t`Not now`}</TextButton>
        ) : (
          // The other one may never press it, so whoever waits for that has another way.
          <span className={together && now.is !== 'asks' ? 'invisible contents' : 'contents'}>
            <TextButton onClick={does.onCode}>{gives ? t`Show my code` : t`Scan their code`}</TextButton>
          </span>
        )}
      </footer>
    </dialog>
  )
}

const HELD = ['mine', 'theirs', 'my-face', 'their-face', 'mark', 'sum', 'coin', 'heads', 'tails']
const LIGHTS = ['light-1', 'light-2', 'light-3']
const WAVES = ['ours-1', 'ours-2', 'ours-3', 'theirs-1', 'theirs-2', 'theirs-3']
const Over = ({ w, h, children }: { w: number; h: number; children: React.ReactNode }) => (
  <svg className="tc-over" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
    {children}
  </svg>
)
/** The four places of eight where the line that lies under goes over the other. */
const OVER = [0, 1, 2, 3]
  .map((k) => {
    const middle = (Math.PI / 8) * (4 * k + 1)
    return `M${Array.from({ length: 9 }, (_, i) => {
      const a = middle + ((i - 4) * Math.PI) / 44
      const out = 19.4 * (1 - 0.24 * Math.cos(4 * a))
      return `${(32 + out * Math.cos(a)).toFixed(2)} ${(32 + out * Math.sin(a)).toFixed(2)}`
    }).join('L')}`
  })
  .join('')

function says(
  now: Now,
  { gives, pays, byTops }: { gives: Gives | undefined; pays: boolean; byTops: boolean },
) {
  switch (now.is) {
    case 'near':
      return [t`Closer`, distance(now.far)]
    case 'given':
      return [t`They have it`, t`Your money comes once they approve it.`]
    case 'wrong':
      return [t`That’s something else`, t`Nobody asks for money there.`]
    case 'beside':
      return [t`Who’s paying?`, t`Choose on either phone.`]
    case 'asks':
      return [t`Now they press Get paid`, t`It stands on their phone.`]
    case 'wanted':
      return [t`They want to pay you`, t`Get paid gives them your address.`]
  }
  const sum = gives?.asks?.sum
  return [
    sum ? t`Get paid ${sum}` : t`Hold phones together`,
    byTops
      ? pays || gives
        ? t`Top to top. They press this button too.`
        : t`Top to top, with Stillmine open on both.`
      : gives
        ? t`Back to back. Theirs only needs Stillmine open.`
        : t`Back to back. They open Get paid.`,
  ]
}
/** Centimetres, and metres when they're further than an arm's length away. */
const distance = (far: number) =>
  far < 1 ? ltr(t`${Math.max(1, Math.round(far * 100))} cm`) : ltr(t`${far.toFixed(1)} m`)
