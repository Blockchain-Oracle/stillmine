/** Hears what sites ask for, notices when the small window they're answered in is closed, and says our messages. */
import { saysMessages } from '@stillmine/ui/messages/program'
import { takes } from '@stillmine/ui/messages/takes'
import { defineBackground } from 'wxt/utils/define-background'
import type { Takes } from '../src/messages.ts'
import { closed, hear } from '../src/sites/hear.ts'
import { signed } from '../src/sites/here.ts'
import { no, type ToBackground } from '../src/sites/talk.ts'

export default defineBackground(() => {
  // Our script in the pages has no business with the list of connected sites, and neither has a page that took it over.
  void chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })

  // Any of the three says it itself while it's in sight. A press opens the full page.
  saysMessages({
    page: '/tab.html',
    pages: ['/tab.html', '/popup.html', '/sidepanel.html'],
    icon: '/icon/128.png',
  })

  chrome.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === 'install') void chrome.tabs.create({ url: chrome.runtime.getURL('/tab.html') })
  })

  chrome.runtime.onMessage.addListener((m: ToBackground | Takes, from, reply) => {
    // Our script in somebody's page can say anything here, so this one is only for our own windows.
    if (m?.kind === 'takes' && from.origin === location.origin) {
      const { registration } = globalThis as unknown as { registration: ServiceWorkerRegistration }
      void takes(registration.pushManager, m.key, true).then(reply, () => reply(undefined))
      return true
    }
    if (m?.kind !== 'ask') return undefined
    void hear(m, from).then(reply, (e) => reply({ is: no('ours', `Stillmine had a problem: ${e}`) }))
    return true
  })

  chrome.windows.onRemoved.addListener((id) => void closed(id, signed))
})
