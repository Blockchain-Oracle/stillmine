/** The wallet, with what a phone has in place of a browser. */
import { API } from '@stillmine/core/config'
import { DataProvider, useIsRestoring } from '@stillmine/ui'
import { browserWallet, useWallet, WalletApp } from '@stillmine/ui/wallet'
import { useEffect } from 'react'
import { Pictures } from '../../../packages/ui/src/wallet/bindings.tsx'
import { Top } from '../../../packages/ui/src/wallet/frame.tsx'
import { askUs, served } from './browser/window.ts'
import { carries } from './draw/layers.tsx'
import { drawsAs } from './draw/style.ts'
import { Glances } from './glance.tsx'
import { Pressed, phoneTells } from './messages.tsx'
import { openedByLinks } from './opened.ts'
import { opened } from './opening.tsx'
import { phonePasskeys as passkeys } from './passkeys.ts'
import { phoneTouch as touch } from './touch.ts'

/** While it's being built, our server runs on the same computer that this app's code comes from. */
const here = __DEV__ && served()?.replace(/:\d+$/, '')
const base = process.env.EXPO_PUBLIC_API ?? (here ? `${here}:8787` : API)
askUs(base)
const value = browserWallet({ base, passkeys, app: true, tells: phoneTells, touch })
openedByLinks()
// A drawer, or a page over the others, shows the same coins as what it opened over.
carries(Pictures)
// A page's own look goes by whether it has this header.
drawsAs(Top, 'header', 'sc-top wl-top')

/** The picture the phone shows while the app starts stays until the first page is there, with what was last known. */
function Ready() {
  const { phase } = useWallet()
  const isKnown = !useIsRestoring() && phase !== 'starting'
  useEffect(() => {
    if (isKnown) opened()
  }, [isKnown])
  return null
}

export default () => (
  <DataProvider>
    <WalletApp value={value}>
      <Ready />
      <Pressed />
      <Glances server={base} />
    </WalletApp>
  </DataProvider>
)
