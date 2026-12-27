/**
 * Everything about one amount. Paying: who, how much, check, and where it is now. Swapping: how much, into what, check. Asking: how much, and the link. And
 * the receipt of anything that happened. The amount stays put in all of it.
 */
import type { ReactNode } from 'react'
import { Redirect, Route, Switch } from 'wouter'
import { EarnDoes } from '../earn/pages.tsx'
import { EarnPage } from '../earn/tab.tsx'
import { GetPaidPage } from '../paid/index.tsx'
import { PaymentPage, ReceiptPage, SendPage } from '../send/index.tsx'
import { SwapPage } from '../swap/index.tsx'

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
      <Route path="/earn/:does/:step?">{(p) => <EarnDoes {...p} />}</Route>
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
