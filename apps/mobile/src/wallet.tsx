/** The wallet, with what a phone has in place of a browser. */
import { API } from '@stillmine/core/config'
import { DataProvider } from '@stillmine/ui'
import { browserWallet, WalletApp } from '@stillmine/ui/wallet'
import { phoneTells, Told } from './messages.tsx'
import { Goes } from './next.tsx'
import { openedByLinks } from './opened.ts'
import { phonePasskeys as passkeys } from './passkeys.ts'

const base = process.env.EXPO_PUBLIC_API ?? API
const value = browserWallet({ base, passkeys, app: true, tells: phoneTells })
openedByLinks()

export default () => (
  <DataProvider>
    <WalletApp value={value}>
      <Told />
      <Goes />
    </WalletApp>
  </DataProvider>
)
