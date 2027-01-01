/**
 * The one part of us that runs while everything is closed: it says what our server wrote, and opens the page that's
 * about. The extension's background runs it, and the website has it as `/messages.js`, made from this very function. So it
 * can't use anything from outside itself.
 */

/** What a page of ours hears. `came`: it's in sight, so it may say it itself. `pressed`: they want to see it. */
export interface Said {
  stillmine: 'came' | 'pressed'
  title: string
  shows: NotificationOptions
}

/** `page`: what's opened when nothing is, and nothing at all when the wallet is the whole site. `pages`: all that can say something themselves. `icon`: ours. */
export function saysMessages({ page, pages, icon }: { page: string; pages: string[]; icon: string }) {
  interface Page {
    url: string
    frameType: string
    visibilityState: string
    focus(): Promise<unknown>
    postMessage(m: Said): void
  }
  type Later = Event & { waitUntil(p: Promise<unknown>): void }
  type Came = Later & { data: { json(): Record<string, string> } | null }
  type Pressed = Later & { notification: Notification }
  const its = globalThis as unknown as {
    addEventListener(name: string, does: (e: Event) => void): void
    registration: ServiceWorkerRegistration
    clients: {
      matchAll(which: { type: 'window'; includeUncontrolled: boolean }): Promise<Page[]>
      openWindow(at: string): Promise<unknown>
    }
  }
  const open = async (which: string[]) => {
    const all = await its.clients.matchAll({ type: 'window', includeUncontrolled: true })
    return all.filter((c) => {
      const { pathname } = new URL(c.url)
      return c.frameType !== 'nested' && which.some((p) => pathname === p || pathname.startsWith(`${p}/`))
    })
  }
  /** It takes the permission back when something comes and nothing is shown. */
  const safari = /^((?!chrom|android).)*safari/i.test(navigator.userAgent)

  its.addEventListener('push', (e) => {
    const { data, waitUntil } = e as Came
    if (!data) return
    const { title = '', text = '', about = '', ...more } = data.json()
    // Another about the same thing takes the first one's place, and is heard again.
    const shows = { ...{ body: text, tag: about, data: more, icon }, renotify: true }
    const came = async () => {
      const seen = (await open(pages)).find((c) => c.visibilityState === 'visible')
      if (seen && !safari) seen.postMessage({ stillmine: 'came', title, shows })
      else await its.registration.showNotification(title, shows)
    }
    waitUntil.call(e, came())
  })
  its.addEventListener('notificationclick', (e) => {
    const { notification: n, waitUntil } = e as Pressed
    n.close()
    const pressed = async () => {
      const [there] = await open([page])
      if (!there)
        return its.clients.openWindow(`${page || '/'}#message=${encodeURIComponent(JSON.stringify(n.data))}`)
      there.postMessage({ stillmine: 'pressed', title: n.title, shows: { data: n.data } })
      return there.focus()
    }
    waitUntil.call(e, pressed())
  })
}
