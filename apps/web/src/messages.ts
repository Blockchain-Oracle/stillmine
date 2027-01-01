/** Messages of the website. What says them is `/messages.js`, and only a browser that was asked and said yes gets it. */
import { type Browser, browserTells } from '@stillmine/ui/messages'
import { takes } from '@stillmine/ui/messages/takes'
import { base } from './at.ts'

const scope = base || '/'
const program = async () => {
  await navigator.serviceWorker.register('/messages.js', { scope })
  return navigator.serviceWorker.ready
}
const SAYS = { granted: 'yes', denied: 'no', default: 'unasked' } as const
const browser: Browser = {
  program,
  takes: async (key) =>
    takes((await (key ? program() : navigator.serviceWorker.getRegistration(scope)))?.pushManager, key),
  allowed: async () => SAYS[Notification.permission],
  ask: async () => (await Notification.requestPermission()) === 'granted',
}
/** Not every browser can: on an iPhone only our app does. */
export const messages =
  'PushManager' in window && 'Notification' in window && 'serviceWorker' in navigator
    ? { tells: browserTells(browser) }
    : {}
