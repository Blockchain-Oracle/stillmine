/**
 * Everything about one amount. Paying: who, how much, check, and where it is now. Swapping: how much, into what, check. Asking: how much, and the link. And
 * the receipt of anything that happened. The amount stays put in all of it.
 */
import type { ReactNode } from 'react'
import { Redirect, Route, Switch } from 'wouter'
import { EarnAmountPage } from '../earn/amount.tsx'
import { CollectPage, EarnCheckPage } from '../earn/check.tsx'
import { EarnPage } from '../earn/tab.tsx'
import type { Does } from '../earn/words.ts'
import { GetPaidPage } from '../paid/index.tsx'
import { PaymentPage, ReceiptPage, SendPage } from '../send/index.tsx'
import { SwapPage } from '../swap/index.tsx'

const TYPED: readonly string[] = ['lend', 'take-out', 'borrow', 'pay-back', 'put-down', 'take-back']
const isDoes = (does: string): does is Does => TYPED.includes(does)

export { Arriving } from '../paid/arriving.tsx'
export { Over } from '../send/index.tsx'

/** `top`: the first line of a tab. `at`: which of them, while a receipt stands over it. */
export default function Pay({ top, at }: { top?: ReactNode; at: string }) {
  return (
    <Switch location={at}>
      {/* One route for all of it: what opens over the card leaves the card where it is. */}
      <Route path="/swap/:step?/:id?">{({ step, id }) => <SwapPage {...{ top, step, id }} />}</Route>
      <Route path="/earn">
        <EarnPage top={top} />
      </Route>
      <Route path="/earn/collect" component={CollectPage} />
      <Route path="/earn/:does">
        {({ does }) =>
          isDoes(does) ? <EarnAmountPage key={does} does={does} /> : <Redirect to="/earn" replace />
        }
      </Route>
      <Route path="/earn/:does/check">
        {({ does }) =>
          isDoes(does) ? <EarnCheckPage key={does} does={does} /> : <Redirect to="/earn" replace />
        }
      </Route>
      <Route path="/send/:step?/:id?">{({ step, id }) => <SendPage {...{ step, id }} />}</Route>
      <Route path="/receive/:ask?/:step?">{({ ask, step }) => <GetPaidPage step={step ?? ask} />}</Route>
      <Route path="/payment/:id">{(p) => <PaymentPage key={p.id} id={p.id} />}</Route>
      <Route path="/activity/:id">{(p) => <ReceiptPage key={p.id} id={p.id} />}</Route>
      <Route>
        <Redirect to="/" replace />
      </Route>
    </Switch>
  )
}
