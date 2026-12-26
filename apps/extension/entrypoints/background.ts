/** Hears what sites ask for, and notices when the small window they're answered in is closed. */
import { defineBackground } from 'wxt/utils/define-background'
import { closed, hear } from '../src/sites/hear.ts'
import { signed } from '../src/sites/here.ts'
import { no, type ToBackground } from '../src/sites/talk.ts'

export default defineBackground(() => {
  // Our script in the pages has no business with the list of connected sites, and neither has a page that took it over.
  void chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })

  chrome.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === 'install') void chrome.tabs.create({ url: chrome.runtime.getURL('/tab.html') })
  })

  chrome.runtime.onMessage.addListener((m: ToBackground, from, reply) => {
    if (m?.kind !== 'ask') return undefined
    void hear(m, from).then(reply, (e) => reply({ is: no('ours', `Stillmine had a problem: ${e}`) }))
    return true
  })

  chrome.windows.onRemoved.addListener((id) => void closed(id, signed))
})
