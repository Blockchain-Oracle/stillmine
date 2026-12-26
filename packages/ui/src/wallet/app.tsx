/** The whole wallet. The website, the popup, the side panel and the tab all show this. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { type Action, isRunning, needsLastLook, whatLands } from '@stillmine/core/flow'
import type { Home } from '@stillmine/core/read/home'
import { walletId } from '@stillmine/core/wallet'
import { placeName } from '@stillmine/core/words'
import { lazy, type ReactNode, Suspense, useEffect, useRef, useState } from 'react'
import { Redirect, Route, Switch, useLocation } from 'wouter'
import { AlertCircle, CheckCircle } from '../icons.tsx'
import { InLanguage } from '../language.tsx'
import { Unbroken } from '../unbroken.tsx'
import { ActivityPage } from './activity.tsx'
import { Arrived } from './arrived.tsx'
import {
  type Around,
  useAroundWallet,
  useHome,
  useKeepFresh,
  useSaved,
  useWallet,
  WalletProvider,
  WithPictures,
} from './bindings.tsx'
import { CoinPage } from './coin.tsx'
import { DID } from './earn/words.ts'
import { First, Frame, Tabs, Toast, useFollow, useOpen, useWide } from './frame.tsx'
import { HomePage } from './home.tsx'
import { AllowPage, FindItemPage, ItemPage } from './items.tsx'
import { beforeFirst } from './landing.ts'
import { plain, useAsked, useLink } from './link.ts'
import { NotHere } from './not-here.tsx'
import { PeoplePage, PersonPage } from './people.tsx'
import { sum } from './pieces.tsx'
import { Own } from './protection/own.tsx'
import { ReceivePage } from './receive.tsx'
import { Opening } from './scene.tsx'
import { Locked, Made, Start } from './start.tsx'

export { browserWallet } from './bindings.tsx'
export { browserOutside } from './theirs.ts'

const Bring = lazy(() => import('./bring.tsx'))
// These start with a press on Home. Asked for as soon as it's drawn, so they're there before anyone presses.
const paying = () => import('./pay/index.tsx')
const Pay = lazy(paying)
const crossing = () => import('./across/index.tsx')
const Across = lazy(crossing)
const picking = () => import('./wallets.tsx')
const Wallets = lazy(picking)
const Join = lazy(() => import('./join.tsx'))
const Look = lazy(() => import('./look.tsx').then((m) => ({ default: m.LookPage })))
const Protection = lazy(() => import('./protection/index.tsx'))
const Settings = lazy(() => import('./settings.tsx'))

export const WalletApp = ({ value }: { value: Around }) => (
  <InLanguage>
    <WalletProvider value={value}>
      <Frame>
        <Safe>
          <Now />
        </Safe>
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
  const { wallet } = useAroundWallet()
  const { phase, wallet: saved, made: how, looking } = useWallet()
  const [last, setLast] = useState(phase)
  /** The one made here a moment ago. Forgotten once it's locked, or another one is on screen. */
  const [made, setMade] = useState<{ id: string; entered?: boolean }>()
  const [, go] = useLocation()
  const link = useLink()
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

  if (phase === 'starting') return null
  // Making a wallet isn't stopped for it. The link still works a quarter of an hour later.
  if (link && phase !== 'making' && phase !== 'checking-key')
    return (
      <Suspense fallback={<Opening />}>
        <Join key={link} link={link} />
      </Suspense>
    )
  if (phase === 'locked') return <Locked />
  if (phase === 'looking' && looking)
    return (
      <Suspense fallback={<Opening />}>
        <Look at={looking} />
      </Suspense>
    )
  if (phase !== 'open' || !saved) return <Start />
  if (made && !made.entered)
    return (
      <Made
        onEnter={(to = '/') => {
          go(to, { replace: true })
          setMade({ ...made, entered: true })
        }}
      />
    )
  return (
    <WithPictures key={walletId(saved)}>
      <Open isNew={!!made && !how?.brought} />
    </WithPictures>
  )
}

const TABS = ['/', '/swap', '/earn', '/activity']
/** A page that comes with its own code. The money is there already, and stays where it is. */
const soon = (page: ReactNode) => <Suspense fallback={<Own step="opening">{null}</Own>}>{page}</Suspense>
/** Good news goes away by itself. Bad news stays until it's closed. */
const GOOD = 5_000

/** `isNew`: made a moment ago, so its first money still has to land. */
function Open({ isNew }: { isNew: boolean }) {
  useKeepFresh()
  const { actions } = useWallet()
  const { server } = useAroundWallet()
  const saved = useSaved()
  const { data } = useHome()
  const [at, go] = useLocation()
  const [ended, setEnded] = useState<Action>()
  const asked = useAsked()
  const seen = useRef<Home>(undefined)
  if (isNew && data?.history && !seen.current?.history) seen.current = beforeFirst(data)

  const follow = useFollow()
  const open = useOpen()
  useEffect(() => void [paying(), picking()], [])
  // What this browser saw leave another network is told to our server again, if it has lost it.
  useEffect(() => void crossing().then((m) => m.remind(server)), [server])

  /** As it stands now: a refusal becomes final two minutes later. */
  const over = ended && (actions.find((a) => a.id === ended.id) ?? ended)
  // Something finished while they were on another page.
  const running = useRef(new Set<string>())
  const watching = at.startsWith('/payment/') ? at.slice('/payment/'.length) : undefined
  useEffect(() => {
    for (const a of actions) {
      if (isRunning(a)) running.current.add(a.id)
      else if (running.current.delete(a.id) && a.id !== watching) setEnded(a)
    }
  }, [actions, watching])
  useEffect(() => {
    if (ended?.state !== 'done') return
    const id = setTimeout(() => setEnded(undefined), GOOD)
    return () => clearTimeout(id)
  }, [ended])

  const wide = useWide()
  const busy = actions.some(isRunning)
  /** Nothing sent to this address would arrive, so nobody is handed it. */
  const wiped = !!data && !data.opened && !!saved.place.friendbot
  // A link from outside never comes over something they're about to approve, or just did: it waits until they leave.
  // A receipt can bring money back, with the passkey.
  const approves =
    !!watching ||
    ['/send/check', '/swap/check', '/earn/collect'].includes(at) ||
    /^\/earn\/.+\/check$/.test(at) ||
    // Another wallet may be asking them right now.
    at.startsWith('/add/from') ||
    at.startsWith('/activity/')
  const arrived = asked && !asked.later && !approves && !wiped
  const top = (
    <First name={saved.name} test={!!saved.place.friendbot} busy={busy} onWallets={() => open('/wallets')} />
  )
  if (arrived) return <Arrived link={asked.link} />
  const pay = soon(<Pay />)
  const across = soon(<Across />)
  const tab = (
    <Suspense
      fallback={
        <Own step="opening" top={top}>
          {null}
        </Own>
      }
    >
      <Pay top={top} />
    </Suspense>
  )
  return (
    <>
      <Switch>
        <Route path="/">
          <HomePage seen={seen} free={!asked && !busy} {...{ top, isNew }} />
        </Route>
        <Route path="/activity">
          <ActivityPage top={top} />
        </Route>
        <Route path="/activity/:id">{pay}</Route>
        <Route path="/swap">{tab}</Route>
        <Route path="/swap/check">{pay}</Route>
        <Route path="/earn">{tab}</Route>
        <Route path="/earn/:does/:step?">{pay}</Route>
        <Route path="/send/:step?">{pay}</Route>
        <Route path="/payment/:id">{pay}</Route>
        <Route path="/receive">{wiped ? <Redirect to="/" replace /> : <ReceivePage />}</Route>
        <Route path="/receive/ask/:step?">{pay}</Route>
        <Route path="/add/*?">{across}</Route>
        <Route path="/coming/:id">{across}</Route>
        <Route path="/coin/:id">{(p) => <CoinPage id={p.id} />}</Route>
        <Route path="/items/find" component={FindItemPage} />
        <Route path="/item/:collection/:number">
          {(p) => <ItemPage collection={p.collection} number={plain(p.number)} />}
        </Route>
        <Route path="/item/:collection/:number/allow">
          {(p) => <AllowPage collection={p.collection} number={plain(p.number)} />}
        </Route>
        <Route path="/people" component={PeoplePage} />
        <Route path="/people/:address">{(p) => <PersonPage key={p.address} address={p.address} />}</Route>
        <Route path="/people/:address/edit">
          {(p) => <PersonPage key={`edit ${p.address}`} address={p.address} edits />}
        </Route>
        <Route path="/wallets">{soon(<Wallets />)}</Route>
        <Route path="/settings/:page?">{soon(<Settings />)}</Route>
        <Route path="/bring">{soon(<Bring onBack={() => go('/')} />)}</Route>
        <Route path="/backup">{soon(<Protection asked />)}</Route>
        <Route path="/protection/:page?">{soon(<Protection />)}</Route>
        <Route>
          <Redirect to="/" replace />
        </Route>
      </Switch>
      {TABS.includes(at) && !wide && <Tabs busy={busy} />}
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
                        : t`Sent ${sum(over.what)}`
              : needsLastLook(over)
                ? t`${sum(over.what)} hasn’t gone yet`
                : t`${sum(over.what)} didn’t go through`}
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
