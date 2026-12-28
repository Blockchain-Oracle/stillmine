/** Between a page and the wallet. It reads only the page's icon, and passes on only what's asked of Stillmine. */
import { defineContentScript } from 'wxt/utils/define-content-script'
import { pageIcon } from '../src/sites/icon.ts'
import {
  type Answer,
  type Asked,
  type AtOnce,
  CALLS,
  LISTENS,
  no,
  type ToPage,
  UNSURE,
} from '../src/sites/talk.ts'

export default defineContentScript({
  matches: ['https://*/*', 'http://localhost/*', 'http://127.0.0.1/*'],
  runAt: 'document_start',
  main() {
    /** Asked, and not answered yet. `late`: what it hears if nobody ever says how it ended. */
    const open = new Map<string, { late: Answer; timer?: ReturnType<typeof setTimeout> }>()
    /** When they last pressed something on this page, and when a request that they had to look at last ended in a no. */
    let pressed = 0
    let ended = 0
    const press = (e: Event) => {
      if (e.isTrusted) pressed = performance.now()
    }
    for (const kind of ['pointerdown', 'keydown']) window.addEventListener(kind, press, true)

    const answer = (id: string, is: Answer) => {
      if (!open.has(id)) return false
      clearTimeout(open.get(id)?.timer)
      open.delete(id)
      window.postMessage({ stillmine: 'answer', id, is }, '/')
      return true
    }
    /** After the wallet's window was open for it. */
    const end = (id: string, is: Answer) => {
      if ('error' in is) ended = performance.now()
      return answer(id, is)
    }

    window.addEventListener('message', async ({ source, data }: MessageEvent<Asked>) => {
      if (source !== window || data?.stillmine !== 'ask') return
      const { id, call, text, options } = data
      if (typeof id !== 'string' || !CALLS.includes(call) || open.has(id)) return
      const late = options?.submit === true ? UNSURE : no('ours', 'Nobody answered in Stillmine.')
      open.set(id, { late })
      try {
        // After a no of any kind, it takes another press. Otherwise a page could go on asking until they give in.
        const touched = navigator.userActivation.hasBeenActive && pressed >= ended
        const icon = touched ? await pageIcon().catch(() => undefined) : undefined
        const now = await chrome.runtime.sendMessage<unknown, AtOnce>({
          ...{ kind: 'ask', id, call, text, options, touched, icon },
        })
        if ('is' in now) return void answer(id, now.is)
        // Whatever happens to the wallet, the page isn't left waiting for ever.
        const timer = setTimeout(() => end(id, late), now.waits - Date.now() + LISTENS)
        if (open.has(id)) open.set(id, { late, timer })
        else clearTimeout(timer)
      } catch {
        answer(id, no('ours', 'Stillmine was updated. Load this page again.'))
      }
    })

    // They've come back to a page that the browser had kept. The wallet has long let go of what it asked.
    window.addEventListener('pageshow', ({ persisted }) => {
      if (persisted) for (const [id, { late }] of open) end(id, late)
    })

    chrome.runtime.onMessage.addListener((m: ToPage, _, reply) => {
      if (m?.kind === 'there') reply(open.has(m.id))
      if (m?.kind === 'answer') reply(end(m.id, m.is))
    })
  },
})
