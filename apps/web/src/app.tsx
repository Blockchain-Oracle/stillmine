import type { Language } from '@stillmine/core/say'
import { Adrift, Coming, Unbroken, withWords } from '@stillmine/ui'
import { inkOf } from '@stillmine/ui/shape'
import { type ComponentType, lazy, Suspense, useEffect } from 'react'
import { Redirect, Route, Switch, useLocation } from 'wouter'
import { base, isBrought, isElsewhere, isWallet, wallet } from './at.ts'
import { address } from './front/happened.json'

const front = (l: Language) => import(`./front/locales/words-${l}.po`)
const Front = lazy(withWords(() => import('./front/index.tsx'), front))
/** The $500 bounty, on a page of its own. Its header is our front page's, and so are that header's words. */
const Bounty = lazy(withWords(() => import('./front/hack/index.tsx'), front))
/** Our video, and what it shows to try. */
const Demo = lazy(withWords(() => import('./front/demo.tsx'), front))
/** For an address of ours with nothing at it. */
const Nothing = lazy(withWords(() => import('./front/lost.tsx'), front))
const Try = lazy(withWords(() => import('./pages/try.tsx')))
const Proof = lazy(withWords(() => import('./pages/proof.tsx')))
/** Pages only for whoever works on the wallet, if this computer has any. Never in a built website. */
const own = import.meta.env.DEV
  ? import.meta.glob<{ default: ComponentType }>('./pages/states.tsx')['./pages/states.tsx']
  : undefined
const Own = own && lazy(withWords(own))
/** At its own address, what this browser kept for it at the old one comes first. Then the page begins again with that. */
const Wallet = lazy(
  withWords(async () => {
    if (isWallet && !isBrought() && (await (await import('@stillmine/ui/brought')).brings())) {
      location.reload()
      await new Promise(() => undefined)
    }
    return import('./pages/wallet.tsx')
  }),
)
/** Where a page of the wallet is on this website: nowhere any more, so it leads to the wallet's own address. */
function Away() {
  const [at] = useLocation()
  useEffect(() => {
    location.replace(`${wallet}${at.slice(base.length)}${location.search}${location.hash}`)
  }, [at])
  return <Coming />
}

export const App = () => (
  <Unbroken at={useLocation()[0]} instead={<Lost />}>
    <Suspense fallback={<While />}>{isWallet ? <Wallet /> : <Website />}</Suspense>
  </Unbroken>
)

const Website = () => (
  <Switch>
    <Route path="/" component={Front} />
    <Route path="/app/*?" component={isElsewhere ? Away : Wallet} />
    <Route path="/try/*?" component={Try} />
    <Route path="/proof" component={Proof} />
    <Route path="/bounty" component={Bounty} />
    <Route path="/demo" component={Demo} />
    {Own && <Route path="/dev/:name?" component={Own} />}
    {/* Our server has written the coin's own title and picture into this page's first lines, for whoever it was sent to. */}
    <Route path="/c/:coin">
      {({ coin }) => <Redirect to={`/app/coin/${encodeURIComponent(coin)}`} replace />}
    </Route>
    {/* A round, by its name: coin, minutes and start. */}
    <Route path="/r/:round">
      {({ round }) => (
        <Redirect to={`/app/round/${encodeURIComponent(round).replaceAll('-', '/')}`} replace />
      )}
    </Route>
    {/* Somebody's page, by their address, and one trade of theirs. */}
    <Route path="/p/:who">
      {({ who }) => <Redirect to={`/app/social/p/${encodeURIComponent(who)}`} replace />}
    </Route>
    <Route path="/p/:who/:trade">
      {({ who, trade }) => (
        <Redirect to={`/app/social/t/${encodeURIComponent(who)}/${encodeURIComponent(trade)}`} replace />
      )}
    </Route>
    <Route path="/look">
      <Redirect to="/app" replace />
    </Route>
    <Route component={Nothing} />
  </Switch>
)

/** While a page's own code comes. The wallet to look at is always the same one, so its colour is known. */
const While = () => {
  const [at] = useLocation()
  if (at.startsWith('/try')) return <Coming ink={inkOf(address)} />
  return isWallet || /^\/(app|c|r|p)(\/|$)/.test(at) ? (
    <Coming />
  ) : (
    <main className="fixed inset-0 bg-page" aria-busy />
  )
}

/** Nothing has loaded yet, the words in their language included. */
const Lost = () => (
  <Adrift title="Couldn’t load Stillmine">
    <button type="button" onClick={() => location.reload()}>
      Try again
    </button>
  </Adrift>
)
