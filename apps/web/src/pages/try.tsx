/** Our own wallet on Testnet, open to whoever wants to look: in the phone on the front page, or by itself. */
import { Guest, guestWallet } from '@stillmine/ui/guest'
import { Router } from 'wouter'
import happened from '../front/happened.json'

const { address, guard, key, pay } = happened
const value = guestWallet(import.meta.env.VITE_API, {
  ...{ owner: address, guard, key, name: 'Stillmine' },
  people: [{ name: 'Ada', address: pay.to }],
})

export default function Try() {
  return (
    <Router base="/try">
      <Guest value={value} own="/app" />
    </Router>
  )
}
