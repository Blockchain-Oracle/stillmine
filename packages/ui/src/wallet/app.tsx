/** The whole wallet. The website, the popup, the side panel and the tab all show this. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { type Action, isRunning, needsLastLook } from '@stillmine/core/flow'
import type { Home } from '@stillmine/core/read/home'
import { walletId } from '@stillmine/core/wallet'
import { lazy, type ReactNode, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Redirect, Route, Switch, useLocation } from 'wouter'
import { useHistoryState } from 'wouter/use-browser-location'
import { AlertCircle, CheckCircle } from '../icons.tsx'
import { InLanguage } from '../language.tsx'
import { Unbroken } from '../unbroken.tsx'
import { ActivityPage, NotYet } from './activity.tsx'
import { ArrivedPage, AskPage } from './ask.tsx'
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
import { Beside, Frame, Opening, Tabs, Toast, useWide } from './frame.tsx'
import { HomePage, StartedOver } from './home.tsx'
import { AllowPage, FindItemPage, ItemPage } from './items.tsx'
import { beforeFirst } from './landing.ts'
import { useAsked, useLink } from './link.ts'
import { NotHere } from './not-here.tsx'
import { PeoplePage, PersonPage } from './people.tsx'
import { sum } from './pieces.tsx'
import { ReceivePage } from './receive.tsx'
import { AmountPage, MemoPage, WhoPage } from './send.tsx'
import type { Showing, Shown } from './sheets.tsx'
import { Locked, Made, Start } from './start.tsx'

export { browserWallet } from './bindings.tsx'
export { browserOutside } from './theirs.ts'

// Asked for as soon as Home is drawn, so it's there before anyone presses.
const Sheets = lazy(() => import('./sheets.tsx'))
const Bring = lazy(() => import('./bring.tsx'))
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
  const [made, setMade] = useState<'just' | 'entered'>()
  const [, go] = useLocation()
  const link = useLink()
  if (phase !== last) {
    setLast(phase)
    if (last === 'making' && phase === 'open') setMade('just')
  }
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
  if (made === 'just')
    return (
      <Made
        onEnter={(to = '/') => {
          go(to, { replace: true })
          setMade('entered')
        }}
      />
    )
  return (
    <WithPictures key={walletId(saved)}>
      <Open isNew={made === 'entered' && !how?.brought} first={sheet} />
    </WithPictures>
  )
}

const TABS = ['/', '/swap', '/earn', '/activity']
/** Nothing stands beside words that are being written down, on any screen. */
const ALONE = ['/backup', '/protection/words', '/protection/leave']
/** A collectible's number may have anything in it. The router may have read it already. */
const plain = (t: string) => {
  try {
    return decodeURIComponent(t)
  } catch {
    return t
  }
}
/** Good news goes away by itself. Bad news stays until it's closed. */
const GOOD = 5_000

/** `isNew`: made a moment ago, so its first money still has to land. */
function Open({ isNew, first }: { isNew: boolean; first?: Showing }) {
  useKeepFresh()
  const { actions, change } = useWallet()
  const saved = useSaved()
  const { data } = useHome()
  const [at, go] = useLocation()
  const [sheet, setSheet] = useState<Shown | undefined>(first && { showing: first, open: true })
  const [held, setHeld] = useState(false)
  const [ended, setEnded] = useState<Action>()
  const asked = useAsked()
  const seen = useRef<Home>(undefined)
  if (isNew && data && !seen.current) seen.current = beforeFirst(data)

  const show = useCallback((showing: Showing) => {
    setEnded(undefined)
    setSheet({ showing, open: true })
  }, [])
  const close = useCallback(() => setSheet((s) => s && { ...s, open: false }), [])

  /** As it stands now: a refusal becomes final two minutes later. */
  const over = ended && (actions.find((a) => a.id === ended.id) ?? ended)
  // Something finished while its drawer was closed.
  const running = useRef(new Set<string>())
  const watching = sheet?.open && sheet.showing.kind === 'action' ? sheet.showing.id : undefined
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
  /** Pressed again while its page is already open beside them, Send or Receive has to show it was heard: it's drawn anew. */
  const pressed = useHistoryState<number>()
  /** The tab last looked at. Beside a page, it stays in sight. */
  const place = useRef('/')
  if (TABS.includes(at)) place.current = at

  const busy = actions.some(isRunning)
  // A link from outside never comes over something they're about to approve: it waits until that's closed.
  const arrived = asked && !sheet
  const tabs = (
    <Switch location={wide ? place.current : at}>
      <Route path="/">
        <HomePage seen={seen} show={show} free={at === '/' && !arrived && !sheet && !busy} />
      </Route>
      <Route path="/activity">
        <ActivityPage show={show} />
      </Route>
      <Route path="/swap">
        <NotYet title={t`Swap`}>{t`Not ready yet. This is where you’ll trade one coin for another.`}</NotYet>
      </Route>
      <Route path="/earn">
        <NotYet
          title={t`Earn`}
        >{t`Not ready yet. This is where you’ll lend your coins and earn on them.`}</NotYet>
      </Route>
    </Switch>
  )
  const pages = (
    <Unbroken at={at} instead={<NotHere />}>
      <Switch>
        <Route path="/send">
          <WhoPage key={pressed} show={show} />
        </Route>
        <Route path="/send/memo" component={MemoPage} />
        <Route path="/send/amount">
          <AmountPage show={show} />
        </Route>
        <Route path="/receive" component={ReceivePage} />
        <Route path="/receive/ask" component={AskPage} />
        <Route path="/coin/:id">{(p) => <CoinPage id={p.id} show={show} />}</Route>
        <Route path="/items/find" component={FindItemPage} />
        <Route path="/item/:collection/:number">
          {(p) => <ItemPage collection={p.collection} number={plain(p.number)} />}
        </Route>
        <Route path="/item/:collection/:number/allow">
          {(p) => <AllowPage collection={p.collection} number={plain(p.number)} />}
        </Route>
        <Route path="/people" component={PeoplePage} />
        <Route path="/people/:address">{(p) => <PersonPage key={p.address} address={p.address} />}</Route>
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
    </Unbroken>
  )
  const quiet = !arrived && TABS.includes(at)
  /** Nothing sent to this address would arrive, so nobody is handed it. */
  const wiped = !!data && !data.opened && !!saved.place.friendbot
  // On a phone it takes the whole page, and nothing of the wallet is behind it.
  if (arrived && !wide) return <ArrivedPage link={asked} />
  return (
    <>
      {wide && (arrived || change || !ALONE.includes(at)) ? (
        <Beside
          {...{ name: saved.name, test: !!saved.place.friendbot, busy, place: place.current, quiet }}
          onWallets={() => show({ kind: 'wallets' })}
          have={tabs}
        >
          {arrived ? (
            <ArrivedPage link={asked} />
          ) : wiped && (quiet || at.startsWith('/receive')) ? (
            <StartedOver />
          ) : quiet ? (
            <ReceivePage key="still" />
          ) : at === '/receive' ? (
            <ReceivePage key={pressed} />
          ) : (
            pages
          )}
        </Beside>
      ) : (
        <>
          {TABS.includes(at) ? tabs : pages}
          {TABS.includes(at) && <Tabs busy={busy} />}
        </>
      )}
      {over && (
        <Toast onOpen={() => show({ kind: 'action', id: over.id })} onClose={() => setEnded(undefined)}>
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
          <Sheets {...{ sheet, held, show, close }} hold={setHeld} onClosed={() => setSheet(undefined)} />
        </Suspense>
      </Unbroken>
    </>
  )
}
