/** The whole wallet. The website, the popup, the side panel and the tab all show this. */
import { type Action, isRunning } from '@stillmine/core/flow'
import type { Home } from '@stillmine/core/read/home'
import { walletId } from '@stillmine/core/wallet'
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Redirect, Route, Switch, useLocation } from 'wouter'
import { AlertCircle, CheckCircle } from '../icons.tsx'
import { ActivityPage, NotYet } from './activity.tsx'
import { ArrivedPage, AskPage } from './ask.tsx'
import {
  type Around,
  useAroundWallet,
  useHome,
  useKeepFresh,
  useWallet,
  WalletProvider,
  WithPictures,
} from './bindings.tsx'
import { CoinPage } from './coin.tsx'
import { Frame, Sheet, Tabs, Toast } from './frame.tsx'
import { HomePage } from './home.tsx'
import { AllowPage, FindItemPage, ItemPage } from './items.tsx'
import { beforeFirst } from './landing.ts'
import { useAsked, useLink } from './link.ts'
import { PeoplePage, PersonPage } from './people.tsx'
import { sum } from './pieces.tsx'
import { ReceivePage } from './receive.tsx'
import { AmountPage, MemoPage, WhoPage } from './send.tsx'
import { SheetFor, type Showing } from './sheets.tsx'
import { Locked, Made, Start } from './start.tsx'

export { browserWallet } from './bindings.tsx'

const Bring = lazy(() => import('./bring.tsx'))
const Join = lazy(() => import('./join.tsx'))
const Protection = lazy(() => import('./protection/index.tsx'))
const Settings = lazy(() => import('./settings.tsx'))
const MustSave = lazy(() => import('./protection/words.tsx').then((m) => ({ default: m.WordsPage })))

/** `sheet`: open with this already showing. Only the page of states uses it. */
export const WalletApp = ({ value, sheet }: { value: Around; sheet?: Showing }) => (
  <WalletProvider value={value}>
    <Frame>
      <Now sheet={sheet} />
    </Frame>
  </WalletProvider>
)

function Now({ sheet }: { sheet?: Showing }) {
  const { wallet } = useAroundWallet()
  const { phase, wallet: saved, made: how } = useWallet()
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
      <Suspense>
        <Join key={link} link={link} />
      </Suspense>
    )
  if (phase === 'locked') return <Locked />
  if (phase !== 'open' || !saved) return <Start />
  if (made === 'just')
    return (
      <Made
        onEnter={() => {
          go('/', { replace: true })
          setMade('entered')
        }}
      />
    )
  // With real money, nobody gets an address to send to before there's a way back to it.
  if (saved.network === 'mainnet' && !saved.words)
    return (
      <Suspense>
        <MustSave must />
      </Suspense>
    )
  return (
    <WithPictures key={walletId(saved)}>
      <Open isNew={made === 'entered' && !how?.brought} first={sheet} />
    </WithPictures>
  )
}

const TABS = ['/', '/swap', '/earn', '/activity']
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
  const { actions } = useWallet()
  const { data } = useHome()
  const [at, go] = useLocation()
  const [sheet, setSheet] = useState<{ showing: Showing; open: boolean } | undefined>(
    first && { showing: first, open: true },
  )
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

  // Never over something they're about to approve: it waits until that's closed.
  if (asked && !sheet) return <ArrivedPage link={asked} />
  return (
    <>
      <Switch>
        <Route path="/">
          <HomePage seen={seen} show={show} />
        </Route>
        <Route path="/send">
          <WhoPage show={show} />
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
          <Suspense>
            <Settings />
          </Suspense>
        </Route>
        <Route path="/activity">
          <ActivityPage show={show} />
        </Route>
        <Route path="/swap">
          <NotYet title="Swap">Not ready yet. This is where you’ll trade one coin for another.</NotYet>
        </Route>
        <Route path="/earn">
          <NotYet title="Earn">Not ready yet. This is where you’ll lend your coins and earn on them.</NotYet>
        </Route>
        <Route path="/bring">
          <Suspense>
            <Bring onBack={() => go('/')} />
          </Suspense>
        </Route>
        <Route path="/protection/:page?">
          <Suspense>
            <Protection />
          </Suspense>
        </Route>
        <Route>
          <Redirect to="/" replace />
        </Route>
      </Switch>
      {TABS.includes(at) && <Tabs busy={actions.some(isRunning)} />}
      {ended && (
        <Toast onOpen={() => show({ kind: 'action', id: ended.id })} onClose={() => setEnded(undefined)}>
          {ended.state === 'done' ? <CheckCircle size={20} /> : <AlertCircle size={20} />}
          {ended.state === 'done'
            ? ended.back
              ? `${sum(ended.what)} came back. They didn’t take it.`
              : `Sent ${sum(ended.what)}`
            : `${sum(ended.what)} didn’t go through`}
        </Toast>
      )}
      <Sheet open={!!sheet?.open} held={held} onClose={close} onClosed={() => setSheet(undefined)}>
        {sheet && (
          <SheetFor
            key={sheet.showing.kind + ('id' in sheet.showing ? sheet.showing.id : '')}
            showing={sheet.showing}
            show={show}
            close={close}
            hold={setHeld}
          />
        )}
      </Sheet>
    </>
  )
}
