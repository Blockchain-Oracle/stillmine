import { webPasskeys } from '@stillmine/core/keys/web'
import { DataProvider } from '@stillmine/ui'
import { browserOutside, browserWallet, WalletApp } from '@stillmine/ui/wallet'
import { Router } from 'wouter'

const value = browserWallet({
  base: import.meta.env.VITE_API,
  passkeys: webPasskeys,
  outside: browserOutside(),
})

export default function WalletPage() {
  return (
    <DataProvider>
      <Router base="/app">
        <WalletApp value={value} />
      </Router>
    </DataProvider>
  )
}
