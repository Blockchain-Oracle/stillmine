/** The whole wallet. The website, the popup, the side panel and the tab all show this. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { type Action, isRunning, needsLastLook } from '@stillmine/core/flow'
import type { Home } from '@stillmine/core/read/home'
import { walletId } from '@stillmine/core/wallet'
import { lazy, type ReactNode, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Redirect, Route, Switch, useLocation } from 'wouter'
import { AlertCircle, CheckCircle } from '../icons.tsx'
import { InLanguage } from '../language.tsx'
import { Unbroken } from '../unbroken.tsx'
import { ActivityPage, NotYet } from './activity.tsx'
import { AddPage } from './add.tsx'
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
import { First, Frame, Opening, Tabs, Toast, useFollow, useWide } from './frame.tsx'
import { HomePage } from './home.tsx'
import { AllowPage, FindItemPage, ItemPage } from './items.tsx'
import { beforeFirst } from './landing.ts'
import { plain, useAsked, useLink } from './link.ts'
import { NotHere } from './not-here.tsx'
import { PeoplePage, PersonPage } from './people.tsx'
import { sum } from './pieces.tsx'
import { Own } from './protection/own.tsx'
import { ReceivePage } from './receive.tsx'
import type { Showing, Shown } from './sheets.tsx'
import { Locked, Made, Start } from './start.tsx'

export { browserWallet } from './bindings.tsx'
export { browserOutside } from './theirs.ts'

// Asked for as soon as Home is drawn, so it's there before anyone presses.
const Sheets = lazy(() => import('./sheets.tsx'))
const Bring = lazy(() => import('./bring.tsx'))
// The same, because paying starts with a press on Home.
const paying = () => import('./pay/index.tsx')
const Pay = lazy(paying)
const Join = lazy(() => import('./join.tsx'))
const Look = lazy(() => import('./look.tsx').then((m) => ({ default: m.LookPage })))
const Protection = lazy(() => import('./protection/index.tsx'))
const Settings = lazy(() => import('./settings.tsx'))

/** `sheet`: open with this already showing. Only the page of states uses it. */
export const WalletApp = ({ value, sheet }: { value: Around; sheet?: Showing }) => (
  <InLanguage>
    <WalletProvider value={value}>
      <Frame>
        <Safe>
          <Now sheet={sheet} />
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

function Now({ sheet }: { sheet?: Showing }) {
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
      <Open isNew={!!made && !how?.brought} first={sheet} />
    </WithPictures>
  )
}

const TABS = ['/', '/swap', '/earn', '/activity']
/** Good news goes away by itself. Bad news stays until it's closed. */
const GOOD = 5_000

/** `isNew`: made a moment ago, so its first money still has to land. */
function Open({ isNew, first }: { isNew: boolean; first?: Showing }) {
  useKeepFresh()
  const { actions } = useWallet()
  const saved = useSaved()
  const { data } = useHome()
  const [at, go] = useLocation()
  const [sheet, setSheet] = useState<Shown | undefined>(first && { showing: first, open: true })
  const [ended, setEnded] = useState<Action>()
  const asked = useAsked()
  const seen = useRef<Home>(undefined)
  if (isNew && data?.history && !seen.current?.history) seen.current = beforeFirst(data)

  const show = useCallback((showing: Showing) => {
    setEnded(undefined)
    setSheet({ showing, open: true })
  }, [])
  const close = useCallback(() => setSheet((s) => s && { ...s, open: false }), [])
  const follow = useFollow()
  useEffect(() => void paying(), [])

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
  const tab = TABS.includes(at)
  const busy = actions.some(isRunning)
  /** Nothing sent to this address would arrive, so nobody is handed it. */
  const wiped = !!data && !data.opened && !!saved.place.friendbot
  // A link from outside never comes over something they're about to approve, or just did: it waits until they leave.
  // A receipt can bring money back, with the passkey.
  const approves = !!sheet || !!watching || at === '/send/check' || at.startsWith('/activity/')
  const arrived = asked && !asked.later && !approves && !wiped
  const top = (
    <First name={saved.name} test={!!saved.place.friendbot} busy={busy} onWallets={() => show('wallets')} />
  )
  if (arrived) return <Arrived link={asked.link} />
  const pay = (
    <Suspense fallback={<Own step="opening">{null}</Own>}>
      <Pay />
    </Suspense>
  )
  return (
    <>
      {/* On Home and Activity it's the first line of the field. */}
      {wide && tab && at !== '/' && at !== '/activity' && <header className="wl-bar">{top}</header>}
      <Switch>
        <Route path="/">
          <HomePage seen={seen} free={!asked && !sheet && !busy} {...{ top, isNew }} />
        </Route>
        <Route path="/activity">
          <ActivityPage top={top} />
        </Route>
        <Route path="/activity/:id">{pay}</Route>
        <Route path="/swap">
          <NotYet
            title={t`Swap`}
          >{t`Not ready yet. This is where you’ll trade one coin for another.`}</NotYet>
        </Route>
        <Route path="/earn">
          <NotYet
            title={t`Earn`}
          >{t`Not ready yet. This is where you’ll lend your coins and earn on them.`}</NotYet>
        </Route>
        <Route path="/send/:step?">{pay}</Route>
        <Route path="/payment/:id">{pay}</Route>
        <Route path="/receive">{wiped ? <Redirect to="/" replace /> : <ReceivePage />}</Route>
        <Route path="/receive/ask/:step?">{pay}</Route>
        <Route path="/add" component={AddPage} />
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
        <Route path="/settings/:page?">
          <Suspense fallback={<Opening back="/" />}>
            <Settings />
          </Suspense>
        </Route>
        <Route path="/bring">
          <Suspense fallback={<Opening back="/" />}>
            <Bring onBack={() => go('/')} />
          </Suspense>
        </Route>
        <Route path="/backup">
          <Suspense fallback={<Opening />}>
            <Protection asked />
          </Suspense>
        </Route>
        <Route path="/protection/:page?">
          <Suspense fallback={<Opening back="/" />}>
            <Protection />
          </Suspense>
        </Route>
        <Route>
          <Redirect to="/" replace />
        </Route>
      </Switch>
      {tab && !wide && <Tabs busy={busy} />}
      {over && (
        <Toast onOpen={() => [setEnded(undefined), follow(over.id)]} onClose={() => setEnded(undefined)}>
          {over.state === 'done' ? <CheckCircle size={20} /> : <AlertCircle size={20} />}
          <span>
            {over.state === 'done'
              ? over.back
                ? t`${sum(over.what)} came back. They didn’t take it.`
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
      <Unbroken
        instead={
          sheet?.open && (
            <Toast onOpen={() => location.reload()} onClose={close}>
              <AlertCircle size={20} />
              <span>
                {t`Couldn’t load this.`}
                <small>
                  <Trans>Try again</Trans>
                </small>
              </span>
            </Toast>
          )
        }
      >
        <Suspense>
          <Sheets {...{ sheet, close }} onClosed={() => setSheet(undefined)} />
        </Suspense>
      </Unbroken>
    </>
  )
}
