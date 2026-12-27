/**
 * Everything about one amount. Paying: who, how much, check, and where it is now. Swapping: how much, into what, check. Asking: how much, and the link. And
 * the receipt of anything that happened. The amount stays put in all of it.
 */
import { type ReactNode, useState } from 'react'
import { Redirect, Route, Switch } from 'wouter'
import { OutAmountPage, OutCheckPage, useThere } from '../across/out.tsx'
import { EarnAmountPage } from '../earn/amount.tsx'
import { CollectPage, EarnCheckPage } from '../earn/check.tsx'
import { EarnPage } from '../earn/tab.tsx'
import type { Does } from '../earn/words.ts'
import { plain } from '../link.ts'
import { SwapPage } from '../swap/index.tsx'
import { AmountPage } from './amount.tsx'
import { AskLinkPage, AskPage } from './ask.tsx'
import { CheckPage } from './check.tsx'
import { Following } from './following.tsx'
import { MemoPage } from './memo.tsx'
import { ReceiptPage } from './receipt.tsx'
import { WhoPage } from './who.tsx'

const TYPED: readonly string[] = ['lend', 'take-out', 'borrow', 'pay-back', 'put-down', 'take-back']
const isDoes = (does: string): does is Does => TYPED.includes(does)

/** Two of its pages are others when it goes to another network. */
function HowMuch() {
  const d = useThere()
  return d ? <OutAmountPage d={d} /> : <AmountPage />
}
function LastLook() {
  const d = useThere()
  // Once it's approved the draft is empty, and the page they read stays until the next one is there.
  const [was, setWas] = useState(d)
  if (d && d !== was) setWas(d)
  return was ? <OutCheckPage d={was} /> : <CheckPage />
}

/** `top`: the first line of a tab. */
export default function Pay({ top }: { top?: ReactNode }) {
  return (
    <Switch>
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
      <Route path="/send" component={WhoPage} />
      <Route path="/send/memo" component={MemoPage} />
      <Route path="/send/amount" component={HowMuch} />
      <Route path="/send/check" component={LastLook} />
      <Route path="/receive/ask" component={AskPage} />
      <Route path="/receive/ask/link" component={AskLinkPage} />
      <Route path="/payment/:id">{(p) => <Following key={p.id} id={p.id} />}</Route>
      <Route path="/activity/:id">{(p) => <ReceiptPage key={p.id} id={plain(p.id)} />}</Route>
      <Route>
        <Redirect to="/" replace />
      </Route>
    </Switch>
  )
}
