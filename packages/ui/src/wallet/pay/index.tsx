/**
 * Everything with an amount to type. Paying: who, how much, check, and where it is now. Asking: how much, and the link.
 * The amount stays put in all of it.
 */
import { Redirect, Route, Switch } from 'wouter'
import { AmountPage } from './amount.tsx'
import { AskLinkPage, AskPage } from './ask.tsx'
import { CheckPage } from './check.tsx'
import { Following } from './following.tsx'
import { MemoPage } from './memo.tsx'
import { WhoPage } from './who.tsx'

export default function Pay() {
  return (
    <Switch>
      <Route path="/send" component={WhoPage} />
      <Route path="/send/memo" component={MemoPage} />
      <Route path="/send/amount" component={AmountPage} />
      <Route path="/send/check" component={CheckPage} />
      <Route path="/receive/ask" component={AskPage} />
      <Route path="/receive/ask/link" component={AskLinkPage} />
      <Route path="/payment/:id">{(p) => <Following key={p.id} id={p.id} />}</Route>
      <Route>
        <Redirect to="/" replace />
      </Route>
    </Switch>
  )
}
