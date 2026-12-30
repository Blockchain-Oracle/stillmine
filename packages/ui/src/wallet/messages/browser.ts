/** Messages from a browser: the website's and the extension's. What says them while we're closed is in `program.ts`. */
import type { Around, PhoneTells } from '../bindings.tsx'
import { inside, isInSight } from './inside.ts'
import { goNext } from './next.tsx'
import type { Said } from './program.ts'
import { tellsWith } from './tells.ts'

export interface Browser extends Pick<PhoneTells, 'allowed' | 'ask'> {
  /** What says them, once it runs. */
  program: () => Promise<ServiceWorkerRegistration>
  /** Where they go. With our key it's made when there's none yet. See `takes.ts`. */
  takes: (key?: string) => Promise<string | undefined>
}

export const browserTells =
  (b: Browser) =>
  ({ wallet, server }: Pick<Around, 'wallet' | 'server'>): PhoneTells => {
    const pressed = async (data: unknown) => {
      const go = await inside(wallet, data)
      if (go) goNext(go)
    }
    const heard = async ({ stillmine: is, title, shows }: Said) => {
      if (is === 'pressed') return pressed(shows.data)
      const about = await inside(wallet, shows.data)
      if (about && !(await isInSight(wallet, about))) await (await b.program()).showNotification(title, shows)
    }
    navigator.serviceWorker.addEventListener('message', ({ data }: MessageEvent<Said | undefined>) => {
      if (data?.stillmine) void heard(data).catch(() => undefined)
    })
    // This page was opened for one they pressed.
    const came = /^#message=(.+)$/.exec(location.hash)?.[1]
    if (came) {
      window.history.replaceState(null, '', location.pathname + location.search)
      try {
        void pressed(JSON.parse(decodeURIComponent(came)))
      } catch {
        // Somebody else wrote it.
      }
    }
    const token = async (known = false) => {
      if (known) return b.takes()
      return (await b.allowed()) === 'yes' ? b.takes(await server.messageKey()) : undefined
    }
    return tellsWith({ kind: 'web', allowed: b.allowed, ask: b.ask, token }, { wallet, server })
  }
