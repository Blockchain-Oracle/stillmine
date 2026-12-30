import { DataProvider } from '@stillmine/ui'
import { Beside, Elsewhere, Fuller } from '@stillmine/ui/extension'
import { browserWallet, WalletApp } from '@stillmine/ui/wallet'
import { Router } from 'wouter'
import { useAddress } from './address.ts'
import { Answers } from './answers.tsx'
import { messages } from './messages.ts'
import { Prompted, passkeysIn } from './prompts.tsx'
import { signed } from './sites/here.ts'
import type { Waiting } from './sites/kept.ts'
import { onRaised } from './sites/kept.ts'
import { sitesHere, whoIs } from './sites/near.ts'
import type { Place } from './start.tsx'

/** `state`: what the page is opened for. */
async function tab(to?: string, state?: string) {
  const { runtime, tabs, windows } = chrome
  const page = runtime.getURL('/tab.html')
  // Whatever they're in the middle of there, they're led back to it. One of the other pages gets a tab of its own.
  const all = to && to !== '/' ? [] : await runtime.getContexts({ contextTypes: [runtime.ContextType.TAB] })
  const open = all.find((c) => c.tabId >= 0 && c.documentUrl?.startsWith(page))
  if (open) {
    await tabs.update(open.tabId, { active: true })
    await windows.update(open.windowId, { focused: true })
  } else await tabs.create({ url: `${page}${state ? `?for=${state}` : ''}${to ? `#${to}` : ''}` })
  if (document.body.dataset.place === 'popup') window.close()
}
const panel = () =>
  // Only right after they pressed something, so nothing may come before it.
  void chrome.sidePanel.open({ windowId: chrome.windows.WINDOW_ID_CURRENT }).then(() => window.close())

const wallet = (place: Place, first?: Waiting) =>
  browserWallet({
    base: import.meta.env.VITE_API,
    passkeys: passkeysIn(place),
    nearby: sitesHere(signed),
    // The window a site opens is only about that site.
    ...(place !== 'asks' && { tells: messages }),
    extension: {
      ...{ place, tab, panel },
      ...(first && { who: whoIs(first.origin, first.icon) }),
      ...(place === 'asks' && { raised: onRaised }),
      ...(place === 'popup' && { Next: Beside }),
      ...(place === 'panel' && { Next: Fuller }),
      ...(place !== 'tab' && { Instead: Elsewhere }),
    },
  })

export const inPlace = (place: Place, first?: Waiting) => (
  <DataProvider>
    <Router hook={useAddress}>
      <WalletApp value={wallet(place, first)}>
        {place === 'asks' && <Answers />}
        {(place === 'popup' || place === 'panel') && <Prompted />}
      </WalletApp>
    </Router>
  </DataProvider>
)
