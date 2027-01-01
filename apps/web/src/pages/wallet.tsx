import { webPasskeys } from '@stillmine/core/keys/web'
import { DataProvider } from '@stillmine/ui'
import { browserOutside, browserWallet, WalletApp } from '@stillmine/ui/wallet'
import { Router } from 'wouter'
import { base } from '../at.ts'
import { messages } from '../messages.ts'

const value = browserWallet({
  base: import.meta.env.VITE_API,
  passkeys: webPasskeys,
  outside: browserOutside(),
  ...messages,
})

export default function WalletPage() {
  return (
    <DataProvider>
      <Router base={base}>
        <WalletApp value={value} />
      </Router>
    </DataProvider>
  )
}
