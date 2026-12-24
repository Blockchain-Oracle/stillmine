import { Mark } from '@stillmine/ui'
import { lazy, Suspense } from 'react'
import { Link, Route, Switch } from 'wouter'

const Dev = lazy(() => import('./pages/dev.tsx'))

export const App = () => (
  <Suspense>
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/dev" component={Dev} />
      <Route component={Missing} />
    </Switch>
  </Suspense>
)

const Home = () => (
  <main className="grid min-h-dvh place-content-center justify-items-center gap-4 p-6 text-center">
    <Mark size={56} />
    <h1 className="max-w-xl text-balance text-total">Keep your Stellar address. Make it quantum-safe.</h1>
    <Link href="/dev" className="text-muted underline underline-offset-4">
      See what works so far
    </Link>
  </main>
)

const Missing = () => (
  <main className="grid min-h-dvh place-content-center justify-items-center gap-2 p-6 text-center">
    <h1 className="text-title">There’s nothing at this address</h1>
    <Link href="/" className="text-muted underline underline-offset-4">
      Go to the start
    </Link>
  </main>
)
