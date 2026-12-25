import { Unbroken, withWords } from '@stillmine/ui'
import { lazy, Suspense } from 'react'
import { Link, Redirect, Route, Switch } from 'wouter'

const Proof = lazy(withWords(() => import('./pages/proof.tsx')))
const States = import.meta.env.DEV ? lazy(withWords(() => import('./pages/states.tsx'))) : undefined
const Rob = lazy(withWords(() => import('./pages/rob.tsx')))
const Wallet = lazy(withWords(() => import('./pages/wallet.tsx')))

export const App = () => (
  <Unbroken instead={<Lost />}>
    <Suspense>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/app/*?" component={Wallet} />
        <Route path="/rob" component={Rob} />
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

/** Not the website's design, which isn't drawn yet. */
const Home = () => (
  <main className="grid min-h-dvh place-content-center justify-items-center gap-4 p-6 text-center">
    <h1 className="max-w-xl text-balance text-title">Keep your Stellar address. Make it quantum-safe.</h1>
    <Link href="/app" className="flex h-14 items-center rounded-button bg-ink px-8 text-button text-page">
      Open the wallet
    </Link>
  </main>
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
