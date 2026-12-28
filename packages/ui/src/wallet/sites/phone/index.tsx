/** Using this address on other people's sites: which are connected, connecting one more, and whatever they ask for. */
import { Redirect, Route, Switch } from 'wouter'
import { ConnectPage } from './connect.tsx'
import { SitesPage } from './list.tsx'
import { SitePage } from './site.tsx'

export default function Sites() {
  return (
    <Switch>
      <Route path="/sites" component={SitesPage} />
      <Route path="/sites/connect">
        <ConnectPage />
      </Route>
      <Route path="/sites/:id">{({ id }) => <SitePage key={id} id={id} />}</Route>
      <Route>
        <Redirect to="/" replace />
      </Route>
    </Switch>
  )
}
