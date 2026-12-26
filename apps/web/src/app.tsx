import { Unbroken, withWords } from '@stillmine/ui'
import { lazy, Suspense } from 'react'
import { Link, Redirect, Route, Switch, useLocation } from 'wouter'

const Front = lazy(
  withWords(
    () => import('./front/index.tsx'),
    (l) => import(`./front/locales/${l}.po`),
  ),
)
const Proof = lazy(withWords(() => import('./pages/proof.tsx')))
const States = import.meta.env.DEV ? lazy(withWords(() => import('./pages/states.tsx'))) : undefined
const Wallet = lazy(withWords(() => import('./pages/wallet.tsx')))

export const App = () => (
  <Unbroken at={useLocation()[0]} instead={<Lost />}>
    <Suspense fallback={<Coming />}>
      <Switch>
        <Route path="/" component={Front} />
        <Route path="/app/*?" component={Wallet} />
        <Route path="/proof" component={Proof} />
        {States && <Route path="/dev/:name?" component={States} />}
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
  location.pathname.startsWith('/app') ? (
    <main className="fixed inset-0 flex flex-col justify-end bg-linear-to-b from-off to-off-low" aria-busy>
      <div className="h-[min(340px,48dvh)] rounded-t-[30px] bg-page md:rounded-t-[40px]" />
    </main>
  ) : (
    <main className="fixed inset-0 bg-surround" aria-busy />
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
