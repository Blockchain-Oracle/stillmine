/** The pages one press away from Home. They come a moment after it, so Home doesn't have to wait for them. */
import { Redirect, Route, Switch } from 'wouter'
import { CoinPage } from './coin.tsx'
import { AllowPage, FindItemPage, ItemPage } from './item.tsx'
import { plain } from './link.ts'
import { PeoplePage, PersonPage } from './people.tsx'
import { ReceivePage } from './receive.tsx'

/** `at`: which of them, while a receipt stands over it. */
export default function Pages({ at }: { at: string }) {
  return (
    <Switch location={at}>
      <Route path="/receive" component={ReceivePage} />
      <Route path="/coin/:id">{(p) => <CoinPage id={p.id} />}</Route>
      <Route path="/items/find" component={FindItemPage} />
      <Route path="/item/:collection/:number">
        {(p) => <ItemPage collection={p.collection} number={plain(p.number)} />}
      </Route>
      <Route path="/item/:collection/:number/allow">
        {(p) => <AllowPage collection={p.collection} number={plain(p.number)} />}
      </Route>
      <Route path="/people" component={PeoplePage} />
      <Route path="/people/:address">{(p) => <PersonPage key={p.address} address={p.address} />}</Route>
      <Route path="/people/:address/edit">
        {(p) => <PersonPage key={`edit ${p.address}`} address={p.address} edits />}
      </Route>
      <Route>
        <Redirect to="/" replace />
      </Route>
    </Switch>
  )
}
