/** The whole wallet. The website, the popup, the side panel and the tab all show this. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ROUND } from '@stillmine/core/config'
import { type Action, isRunning, needsLastLook, type What, whatLands } from '@stillmine/core/flow'
import type { Home } from '@stillmine/core/read/home'
import { walletId } from '@stillmine/core/wallet'
import { placeName } from '@stillmine/core/words'
import { lazy, type ReactNode, Suspense, useEffect, useRef, useState } from 'react'
import { Redirect, Route, Switch, useLocation } from 'wouter'
import { Coming } from '../coming.tsx'
import { AlertCircle, CheckCircle } from '../icons.tsx'
import { InLanguage, laterWords, withWords } from '../language.tsx'
import ring from '../logos/ring.webp'
import { Unbroken } from '../unbroken.tsx'
import { canFind, leave, opensOver, pageUnder } from './above.ts'
import { Bar } from './bar.tsx'
import {
  type Around,
  useAroundWallet,
  useHome,
  useKeepFresh,
  useNews,
  useSaved,
  useStranger,
  useVisits,
  useWallet,
  WalletProvider,
  WithPictures,
} from './bindings.tsx'
import { DID } from './earn/words.ts'
import { asksToFind, First } from './first.tsx'
import { Frame, isShown, Toast, Top, useFollow, useOpen, useWide } from './frame.tsx'
import { firstWords } from './gate/words.ts'
import { HomePage } from './home.tsx'
import { beforeFirst } from './landing.ts'
import { drawn, later } from './later.tsx'
import { approves, plain, useAsked, useLink } from './link.ts'
import { Wall } from './mine.tsx'
import { useOver } from './network.tsx'
import { NotHere } from './not-here.tsx'
import { didOf, titleOf } from './perps/words.ts'
import { sum } from './pieces.tsx'
import { around } from './plus.tsx'
import { Opening } from './scene.tsx'
import { useWaitingTitle } from './sites/visit.tsx'
import { LOOKS, StrangerTop, useComesFor } from './stranger.tsx'
import { useWants } from './touch/open.ts'

export {
  type Around,
  browserWallet,
  type PhoneTells,
  type Touch,
  type Touched,
  useAroundWallet,
  useHome,
  useWallet,
} from './bindings.tsx'
export { useOpen } from './frame.tsx'
export { approves, openAsk, openLink } from './link.ts'
export { asking } from './sites/visit.tsx'
export { browserOutside } from './theirs.ts'

// Only for somebody whose wallet isn't open. Everyone else goes straight to their money and never downloads these.
const outside = withWords(() => import('./gate/index.tsx'), firstWords)
const Start = later(() => outside().then((m) => m.Start))
const Made = later(() => outside().then((m) => m.Made))
const Locked = later(() => outside().then((m) => m.Locked))
/** Two phones held together. Only on a phone. */
const Beside = later(withWords(() => import('./touch/index.tsx').then((m) => m.default), laterWords))
const Arrived = later(withWords(() => import('./send/opening.tsx').then((m) => m.Arrived), laterWords))
const Bring = lazy(withWords(() => import('./gate/bring.tsx'), firstWords))
// These start with a press on Home. Asked for as soon as it's drawn, so they're there before anyone presses.
const paying = withWords(() => import('./pay/index.tsx'), laterWords)
const Pay = later(() => paying().then((m) => m.default))
const Over = later(() => paying().then((m) => m.Over), true)
const Arriving = later(() => paying().then((m) => m.Arriving), true)
const ActivityPage = later(withWords(() => import('./activity.tsx').then((m) => m.ActivityPage), laterWords))
const Pages = later(withWords(() => import('./pages.tsx').then((m) => m.default), laterWords))
const RoundPage = later(withWords(() => import('./rounds/page.tsx').then((m) => m.RoundPage), laterWords))
const PerpPage = later(withWords(() => import('./perps/page.tsx').then((m) => m.PerpPage), laterWords))
const EarnPage = later(withWords(() => import('./earn/page.tsx').then((m) => m.EarnPage), laterWords))
const WayPage = later(withWords(() => import('./earn/way.tsx').then((m) => m.WayPage), laterWords))
/** The rounds they're in, wherever they are in the app. */
const Watches = later(() => around().then((m) => m.Watches), true)
const Explore = later(withWords(() => import('./explore/index.tsx').then((m) => m.Explore), laterWords))
const Social = later(withWords(() => import('./social/index.tsx').then((m) => m.Social), laterWords))
/** What's said while the app is open, and what's heard about it while it's closed. */
const Ringing = later(
  withWords(() => import('./messages/ringing.tsx').then((m) => m.Ringing), laterWords),
  true,
)
const Heard = later(() => import('./messages/index.tsx').then((m) => m.Heard), true)
const crossing = withWords(() => import('./across/index.tsx'), laterWords)
const Across = later(() => crossing().then((m) => m.default))
const Wallets = later(withWords(() => import('./wallets.tsx').then((m) => m.default), laterWords))
const AHEAD = [
  Pay,
  Over,
  Arriving,
  ActivityPage,
  Wall,
  Explore,
  Social,
  Pages,
  RoundPage,
  PerpPage,
  EarnPage,
  WayPage,
  Across,
  Wallets,
  Arrived,
]
const Join = lazy(withWords(() => import('./gate/join.tsx'), firstWords))
const Look = lazy(
  withWords(() => import('./gate/look.tsx').then((m) => ({ default: m.LookPage })), firstWords),
)
const Protection = lazy(withWords(() => import('./protection/index.tsx'), laterWords))
const Settings = lazy(withWords(() => import('./settings/index.tsx'), laterWords))
const Sites = lazy(withWords(() => import('./sites/index.tsx'), laterWords))

/** `children`: what a place of its own adds to every page. */
export const WalletApp = ({ value, children }: { value: Around; children?: ReactNode }) => (
  <InLanguage>
    <WalletProvider value={value}>
      <Frame>
        <Safe>
          <Now />
        </Safe>
        {value.tells && (
          <Suspense>
            <Heard />
          </Suspense>
        )}
        {children}
      </Frame>
    </WalletProvider>
  </InLanguage>
)

/** Wherever it went wrong, going somewhere else is a fresh start. */
function Safe({ children }: { children: ReactNode }) {
  const [at] = useLocation()
  return (
    <Unbroken at={at} instead={<NotHere />}>
      {children}
    </Unbroken>
  )
}

function Now() {
  const { wallet, extension } = useAroundWallet()
  const { phase, wallet: saved, made: how, looking, adding } = useWallet()
  const [last, setLast] = useState(phase)
  /** The one made here a moment ago. Forgotten once it's locked, or another one is on screen. */
  const [made, setMade] = useState<{ id: string; entered?: boolean }>()
  const [at, go] = useLocation()
  const link = useLink()
  const adds = at === '/new' && phase !== 'starting' && phase !== 'locked'
  useEffect(() => {
    if (!adds) return
    if (['open', 'visiting'].includes(wallet.get().phase)) wallet.add()
    go('/', { replace: true })
  }, [adds, go, wallet])
  if (phase !== last) setLast(phase)
  if (last === 'making' && phase === 'open' && saved) setMade({ id: walletId(saved) })
  else if (made && (phase === 'locked' || (saved && walletId(saved) !== made.id))) setMade(undefined)
  useEffect(() => {
    const used = () => wallet.used()
    for (const e of ['pointerdown', 'keydown']) window.addEventListener(e, used, { passive: true })
    return () => {
      for (const e of ['pointerdown', 'keydown']) window.removeEventListener(e, used)
    }
  }, [wallet])

  // Whatever they do next, a passkey may be asked for. What makes its keys is too heavy to wait for before this is drawn.
  useEffect(() => void import('@stillmine/core/keys/sign').catch(() => undefined), [])

  // Somebody was sent a coin and has no wallet: they see it first. What brings money or asks for some goes before it.
  const asked = useAsked()
  const looks = phase === 'none' && !adding && !extension && !(asked && !asked.later) && LOOKS.test(at)
  useComesFor(looks ? at : undefined)

  // One of them turns into the next, so they're all there with the first.
  const isOutside = phase !== 'open' && phase !== 'starting'
  useEffect(() => {
    if (isOutside) for (const page of [Start, Made, Locked]) page.load().catch(() => undefined)
  }, [isOutside])

  if (phase === 'starting') return <Coming />
  // Making a wallet isn't stopped for it, and neither is anything they may be approving. The link works for a quarter of
  // an hour, so it can wait until they leave that page.
  const busy = phase === 'open' && (approves(at) || at.startsWith('/protection/'))
  if (link && phase !== 'making' && phase !== 'checking-key' && !busy)
    return (
      <Suspense fallback={<Opening />}>
        <Join key={link} link={link} />
      </Suspense>
    )
  if (phase === 'locked')
    return (
      <Suspense fallback={<Coming />}>
        <Locked />
      </Suspense>
    )
  if (phase === 'looking' && looking)
    return (
      <Suspense fallback={<Opening />}>
        <Look at={looking} />
      </Suspense>
    )
  if (phase === 'visiting' || looks)
    return (
      <WithPictures key={phase}>
        <Open isNew={false} />
      </WithPictures>
    )
  if (phase !== 'open' || !saved)
    return extension?.Instead ? (
      <extension.Instead />
    ) : (
      <Suspense fallback={<Coming ink={null} />}>
        <Start />
      </Suspense>
    )
  if (made && !made.entered)
    return (
      <Suspense fallback={<Coming />}>
        <Made
          onEnter={(to = '/') => {
            go(to, { replace: true })
            setMade({ ...made, entered: true })
          }}
        />
      </Suspense>
    )
  return (
    <WithPictures key={walletId(saved)}>
      <Open isNew={!!made && !how?.brought} />
    </WithPictures>
  )
}

/** The pages with the bar on them, so Home is always one press away. Whoever is paying or approving isn't led away. */
const PLACES =
  /^\/(swap|earn|explore(\/.+)?|social(\/(board|following))?|activity|people|settings|sites|protection)?$/
/** A computer has room for it on these too: it stands in their first line. */
const ROOMY = /^\/(settings\/about|protection\/devices|(coin|round|perp|way|social)\/.+)$/
/**
 * What can be seen on a network where they have no wallet. Everything else would pay from one, or hand out an address that
 * nobody has the key of there.
 */
const SEEN =
  /^\/((plus|find|swap|earn|activity|explore|settings)?|explore\/.+|social(\/(?!me$).+)?|(coin|round|perp|way)\/.+|settings\/(about|currency|language|messages|network))$/
/** What they pressed needs a wallet, so this is where they make one. The pages that start with an old key are there too. */
function Makes() {
  const { wallet } = useAroundWallet()
  const [at, go] = useLocation()
  useEffect(() => {
    if (at !== '/bring' && at !== '/connect') go('/', { replace: true })
    wallet.add()
  }, [at, go, wallet])
  return <Paper />
}
/** Followed on a page, and not in the drawer. */
const APART = new Set<What['kind']>(['swap', 'out', 'bet', 'trade', 'earn'])
/** What opens over a tab leaves the tab under it as it was. */
const tab = (at: string) => (at.startsWith('/swap/') ? '/swap' : at)
/** A trade is known by its name, and everything else by how much it is. */
const calledOf = (w: What) => (w.kind === 'trade' ? titleOf(w) : sum(w))
/** The code and the request turn into whoever paid, so nothing else has to say it. */
const TELLS = /^\/(receive(\/ask\/link)?|add(\/exchange)?)$/
/** A page that comes with its own code. The money is there already, and stays where it is. */
/** Most pages are here sooner than this, and a mark would only be a flash. */
const SLOW = 400
/**
 * The page is on its way: empty paper, and on a place whose wallet it is. A big number would only jump away again. Our
 * ring turns on it when it takes longer.
 */
function Paper({ top }: { top?: ReactNode }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const id = setTimeout(() => setSlow(true), SLOW)
    return () => clearTimeout(id)
  }, [])
  return (
    <main className="sc sw" aria-busy>
      {top && <Top>{top}</Top>}
      {slow && <img className="sw-turns" src={ring} alt="" />}
    </main>
  )
}
const soon = (page: ReactNode) => <Suspense fallback={<Paper />}>{page}</Suspense>
/** Good news goes away by itself. Bad news stays until it's closed. */
const GOOD = 5_000

/** `isNew`: made a moment ago, so its first money still has to land. */
function Open({ isNew }: { isNew: boolean }) {
  useKeepFresh()
  const { actions } = useWallet()
  const { server, touch, extension } = useAroundWallet()
  const visits = useVisits()
  const stranger = useStranger()
  const saved = useSaved()
  const { data } = useHome()
  const [at, go] = useLocation()
  const [ended, setEnded] = useState<Action>()
  const asked = useAsked()
  const seen = useRef<Home>(undefined)
  if (isNew && data?.history && !seen.current?.history) seen.current = beforeFirst(data)

  const follow = useFollow()
  useEffect(() => {
    void drawn().then(() => {
      for (const page of AHEAD) page.load().catch(() => undefined)
    })
  }, [])
  // What this browser saw leave another network is told to our server again, if it has lost it.
  useEffect(() => void crossing().then((m) => m.remind(server)), [server])

  /** As it stands now: a refusal becomes final two minutes later. */
  const over = ended && (actions.find((a) => a.id === ended.id) ?? ended)
  // Something finished while they were on another page.
  const running = useRef(new Set<string>())
  const { paying } = useWants()
  const watching = /^\/(?:payment|(?:swap|send)\/on)\/(.+)$/.exec(at)?.[1] ?? paying
  useEffect(() => {
    for (const a of actions) {
      if (isRunning(a)) running.current.add(a.id)
      else if (running.current.delete(a.id) && a.id !== watching && !isShown(a.id)) setEnded(a)
    }
  }, [actions, watching])
  useEffect(() => {
    if (ended?.state !== 'done') return
    const id = setTimeout(() => setEnded(undefined), GOOD)
    return () => clearTimeout(id)
  }, [ended])

  const news = useNews()
  /** Nothing sent to this address would arrive, so nobody is handed it. */
  const wiped = !!data && !data.opened && !visits && !!saved.place.friendbot
  const shows = opensOver(at)
  const [, list, one = ''] = shows ?? []
  const paid = list === 'payment' && actions.find((a) => a.id === plain(one))?.what.kind
  // Those have a page of their own that shows how it goes.
  const lifted = list ? !paid || !APART.has(paid) : !!shows && !wiped
  // Once it has been there it stays, so it can go the way it came.
  const [drawer, setDrawer] = useState(lifted)
  if (lifted && !drawer) setDrawer(true)
  /** The plus is open. Its menu is a step of its own in the browser's list, so Back closes it. */
  const starts = at === '/plus'
  /** The page that's really in sight. */
  const under = lifted || starts ? pageUnder(at) : at

  const open = useOpen()
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const key = asksToFind(e)
      if (!key) return
      if (at === '/find') {
        if (key !== 'keys') return
        e.preventDefault()
        if (!leave()) go(pageUnder(at), { replace: true })
        return
      }
      // Something else is being answered, or approved.
      const asks = document.querySelector('dialog[open]') && !lifted
      if (asks || wiped || approves(at) || !canFind(at)) return
      e.preventDefault()
      open('/find')
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [at, lifted, wiped, go, open])

  useWaitingTitle()
  const wide = useWide()
  const busy = actions.some(isRunning)
  const arrived = asked && !asked.later && !approves(at) && !wiped
  const [choosing, setChoosing] = useState(false)
  const side = useOver()
  const top = stranger ? (
    <StrangerTop />
  ) : (
    <First {...{ isNew }} open={choosing} onOpen={() => setChoosing(true)} />
  )
  if (arrived) return soon(<Arrived link={asked.link} />)
  if (visits && !SEEN.test(at)) return <Makes />
  const pay = soon(<Pay at={under} />)
  const pages = soon(<Pages at={under} />)
  const across = soon(<Across />)
  const onTab = (page: ReactNode) => <Suspense fallback={<Paper top={top} />}>{page}</Suspense>
  return (
    <>
      <Switch location={under}>
        <Route path="/">
          {/* With a drawer over it they're busy with that, and Home's own question waits. */}
          <HomePage {...{ seen, top, isNew }} free={at === '/' && !asked && !busy} over={side} />
        </Route>
        <Route path="/activity">{onTab(<ActivityPage top={top} />)}</Route>
        <Route path="/activity/:id">{pay}</Route>
        <Route path="/swap/:step?/:id?">{onTab(<Pay top={top} at={under} />)}</Route>
        <Route path="/explore/:kind?">{(p) => onTab(<Explore kind={p.kind} top={top} />)}</Route>
        <Route path="/social/*?">
          {wide || PLACES.test(under)
            ? onTab(<Social at={under} top={top} />)
            : soon(<Social at={under} top={top} />)}
        </Route>
        <Route path="/earn">{onTab(<EarnPage top={top} />)}</Route>
        <Route path="/earn/:does/:step?">{pay}</Route>
        <Route path="/send/:step?/:id?">{pay}</Route>
        <Route path="/payment/:id">{pay}</Route>
        <Route path="/receive/*?">{wiped ? <Redirect to="/" replace /> : pay}</Route>
        <Route path="/add/*?">{across}</Route>
        <Route path="/coming/:id">{across}</Route>
        <Route path="/coin/:id">{wide ? onTab(<Pages top={top} at={under} />) : pages}</Route>
        <Route path="/round/:coin/:minutes/:start?">
          {(p) => {
            const page = <RoundPage key={p.coin} {...p} top={top} />
            return wide ? onTab(page) : soon(page)
          }}
        </Route>
        <Route path="/perp/:on">
          {(p) => {
            const page = <PerpPage key={p.on} {...p} top={top} />
            return wide ? onTab(page) : soon(page)
          }}
        </Route>
        <Route path="/way/:id">
          {(p) => {
            const page = <WayPage key={p.id} {...p} top={top} />
            return wide ? onTab(page) : soon(page)
          }}
        </Route>
        <Route path="/items/find">{pages}</Route>
        <Route path="/item/*">{pages}</Route>
        <Route path="/people/*?">{wide ? onTab(<Pages top={top} at={under} />) : pages}</Route>
        <Route path="/settings/:page?">{(wide ? onTab : soon)(<Settings top={top} />)}</Route>
        <Route path="/sites/:id?">{(wide && under === '/sites' ? onTab : soon)(<Sites top={top} />)}</Route>
        <Route path="/bring">{soon(<Bring onBack={() => go('/')} />)}</Route>
        <Route path="/backup">{soon(<Protection asked />)}</Route>
        <Route path="/protection/:page?">{(wide ? onTab : soon)(<Protection top={top} />)}</Route>
        <Route>
          <Redirect to="/" replace />
        </Route>
      </Switch>
      {(PLACES.test(tab(under)) || (wide && ROOMY.test(under))) && (
        <Bar at={tab(under)} wide={wide} open={starts} />
      )}
      {drawer && (
        <Suspense>
          <Over at={lifted ? at : ''} />
        </Suspense>
      )}
      {/* The window a site opens says at its top who is asking. Nothing slides over that. */}
      {extension?.place !== 'asks' && (
        <Suspense>
          <Arriving {...{ news, under }} told={(under === '/' && !lifted) || TELLS.test(at)} />
          <Ringing />
          {!stranger && <Watches here={!visits} />}
        </Suspense>
      )}
      {touch && !wiped && !choosing && (
        <Suspense>
          <Beside at={at} />
        </Suspense>
      )}
      {choosing && (
        <Suspense>
          <Wallets onClose={() => setChoosing(false)} />
        </Suspense>
      )}
      {over && (
        <Toast onOpen={() => [setEnded(undefined), follow(over.id)]} onClose={() => setEnded(undefined)}>
          {over.state === 'done' ? <CheckCircle size={20} /> : <AlertCircle size={20} />}
          <span>
            {over.state === 'done'
              ? over.back
                ? t`${sum(over.what)} came back. They didn’t take it.`
                : over.job.link
                  ? t`Your link for ${sum(over.what)} is ready`
                  : over.what.kind === 'swap'
                    ? t`Swapped ${sum(over.what)}`
                    : over.what.kind === 'earn'
                      ? `${DID[over.what.does]}: ${sum(over.what)}`
                      : over.what.kind === 'out'
                        ? t`${sum({ ...over.what, amount: whatLands(over.what) })} arrived on ${placeName(over.what.there)}`
                        : over.what.kind === 'bet'
                          ? t`Your bet on ${ROUND.coins[over.what.round.coin].name} is in`
                          : over.what.kind === 'trade'
                            ? didOf(over.what)
                            : t`Sent ${sum(over.what)}`
              : needsLastLook(over)
                ? t`${calledOf(over.what)} hasn’t gone yet`
                : t`${calledOf(over.what)} didn’t go through`}
            {over.state !== 'done' && (
              <small>
                <Trans>See why</Trans>
              </small>
            )}
          </span>
        </Toast>
      )}
    </>
  )
}
