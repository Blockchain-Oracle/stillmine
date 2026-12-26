/** Money in and money out: where theirs is now, dollars from another network, and what follows them here. */
import { Redirect, Route, Switch } from 'wouter'
import { ArrivingPage } from './arriving.tsx'
import { FromOther } from './from.tsx'
import { CardPage, OutPage, WherePage } from './where.tsx'

export { remind } from './kept.ts'

export default function Across() {
  return (
    <Switch>
      <Route path="/add" component={WherePage} />
      <Route path="/add/from/:step?">{({ step }) => <FromOther step={step} />}</Route>
      <Route path="/add/card" component={CardPage} />
      <Route path="/add/out" component={OutPage} />
      <Route path="/coming/:id">{({ id }) => <ArrivingPage key={id} id={id} />}</Route>
      <Route>
        <Redirect to="/" replace />
      </Route>
    </Switch>
  )
}
