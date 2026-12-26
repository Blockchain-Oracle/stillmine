import { webPasskeys } from '@stillmine/core/keys/web'
import { DataProvider } from '@stillmine/ui'
import { browserOutside, browserWallet, WalletApp } from '@stillmine/ui/wallet'
import { Router } from 'wouter'

const value = browserWallet(import.meta.env.VITE_API, webPasskeys, browserOutside())

export default function WalletPage() {
  return (
    <DataProvider>
      <Router base="/app">
        <WalletApp value={value} />
      </Router>
    </DataProvider>
  )
}
