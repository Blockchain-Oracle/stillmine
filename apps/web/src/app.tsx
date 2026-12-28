import { Unbroken, withWords } from '@stillmine/ui'
import { type ComponentType, lazy, Suspense } from 'react'
import { Link, Redirect, Route, Switch, useLocation } from 'wouter'

const Front = lazy(
  withWords(
    () => import('./front/index.tsx'),
    (l) => import(`./front/locales/words-${l}.po`),
  ),
)
const Try = lazy(withWords(() => import('./pages/try.tsx')))
const Proof = lazy(withWords(() => import('./pages/proof.tsx')))
/** Pages only for whoever works on the wallet, if this computer has any. Never in a built website. */
const own = import.meta.env.DEV
  ? import.meta.glob<{ default: ComponentType }>('./pages/states.tsx')['./pages/states.tsx']
  : undefined
const Own = own && lazy(withWords(own))
const Wallet = lazy(withWords(() => import('./pages/wallet.tsx')))

export const App = () => (
  <Unbroken at={useLocation()[0]} instead={<Lost />}>
    <Suspense fallback={<Coming />}>
      <Switch>
        <Route path="/" component={Front} />
        <Route path="/app/*?" component={Wallet} />
        <Route path="/try/*?" component={Try} />
        <Route path="/proof" component={Proof} />
        {Own && <Route path="/dev/:name?" component={Own} />}
        <Route path="/look">
          <Redirect to="/app" replace />
        </Route>
        <Route component={Missing} />
      </Switch>
    </Suspense>
  </Unbroken>
)

/** While a page's own code comes: the same two parts it's about to have, and nothing said about it. */
const Coming = () =>
  /^\/(app|try)/.test(location.pathname) ? (
    <main className="fixed inset-0 flex flex-col justify-end bg-off" aria-busy>
      <div className="h-[min(340px,48dvh)] rounded-t-[30px] bg-page md:rounded-t-[40px]" />
    </main>
  ) : (
    <main className="fixed inset-0 bg-page" aria-busy />
  )

const Missing = () => (
  <main className="grid min-h-dvh place-content-center justify-items-center gap-2 p-6 text-center">
    <h1 className="text-title">There’s nothing at this address</h1>
    <Link href="/" className="text-soft underline underline-offset-4">
      Go to the start
    </Link>
  </main>
)

/** Nothing has loaded yet, the words in their language included. */
const Lost = () => (
  <main className="grid min-h-dvh place-content-center justify-items-center gap-2 p-6 text-center">
    <h1 className="text-title">Couldn’t load Stillmine</h1>
    <button
      type="button"
      onClick={() => location.reload()}
      className="text-soft underline underline-offset-4"
    >
      Try again
    </button>
  </main>
)
