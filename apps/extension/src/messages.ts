/** Messages of the extension. Its background says them, and Chrome asks once somebody wants them. */
import { browserTells } from '@stillmine/ui/messages'

/** What a window of ours asks the background: where messages go. */
export interface Takes {
  kind: 'takes'
  key: string | undefined
}

const WHAT = { permissions: ['notifications'] } satisfies chrome.permissions.Permissions
export const messages = browserTells({
  program: () => navigator.serviceWorker.ready,
  // Chrome never says that somebody refused, and asks again when we do.
  allowed: async () => ((await chrome.permissions.contains(WHAT)) ? 'yes' : 'unasked'),
  ask: () => chrome.permissions.request(WHAT),
  // The background asks for it: from here, Chrome only gives the kind that always shows something.
  takes: (key) => chrome.runtime.sendMessage({ kind: 'takes', key } satisfies Takes),
})
