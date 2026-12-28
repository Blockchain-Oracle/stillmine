/** Money in and money out: where theirs is now, dollars from another network, and what follows them here. */
import { Redirect, Route, Switch } from 'wouter'
import { OutPage, WherePage } from './where.tsx'

export { remind } from './kept.ts'

export default function Across() {
  return (
    <Switch>
      <Route path="/add" component={WherePage} />
      <Route path="/add/from/*?">
        <Redirect to="/swap" state="bridge" replace />
      </Route>
      <Route path="/add/out" component={OutPage} />
      <Route path="/coming/:id">
        {({ id }) => (
          <Redirect to={`/swap/in/${id}`} state={window.history.state ?? { home: true }} replace />
        )}
      </Route>
      <Route>
        <Redirect to="/" replace />
      </Route>
    </Switch>
  )
}
