import { webPasskeys } from '@stillmine/core/keys/web'
import { browserWallet, WalletApp } from '@stillmine/ui/wallet'
import { Router } from 'wouter'

const value = browserWallet(import.meta.env.VITE_API, webPasskeys)

export default function WalletPage() {
  return (
    <Router base="/app">
      <WalletApp value={value} />
    </Router>
  )
}
