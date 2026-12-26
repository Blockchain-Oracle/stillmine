/** Between a page and the wallet. It reads nothing from the page, and passes on only what's asked of Stillmine. */
import { defineContentScript } from 'wxt/utils/define-content-script'
import {
  type Answer,
  type Asked,
  type AtOnce,
  CALLS,
  isNo,
  LISTENS,
  no,
  type ToPage,
} from '../src/sites/talk.ts'

export default defineContentScript({
  matches: ['https://*/*', 'http://localhost/*', 'http://127.0.0.1/*'],
  runAt: 'document_start',
  main() {
    /** Asked, and not answered yet. */
    const open = new Map<string, ReturnType<typeof setTimeout> | undefined>()
    /** When they last pressed something on this page, and when they last said no to it. */
    let pressed = 0
    let refused = 0
    const press = (e: Event) => {
      if (e.isTrusted) pressed = performance.now()
    }
    for (const kind of ['pointerdown', 'keydown']) window.addEventListener(kind, press, true)

    const answer = (id: string, is: Answer) => {
      if (!open.has(id)) return false
      if (isNo(is)) refused = performance.now()
      clearTimeout(open.get(id))
      open.delete(id)
      window.postMessage({ stillmine: 'answer', id, is }, '/')
      return true
    }

    window.addEventListener('message', async ({ source, data }: MessageEvent<Asked>) => {
      if (source !== window || data?.stillmine !== 'ask') return
      const { id, call, text, options } = data
      if (typeof id !== 'string' || !CALLS.includes(call) || open.has(id)) return
      open.set(id, undefined)
      try {
        // After a no, it takes another press. Otherwise a page could go on asking until they give in.
        const touched = navigator.userActivation.hasBeenActive && pressed >= refused
        const now = await chrome.runtime.sendMessage<unknown, AtOnce>({
          ...{ kind: 'ask', id, call, text, options, touched },
        })
        if ('is' in now) return void answer(id, now.is)
        // Whatever happens to the wallet, the page isn't left waiting for ever.
        const late = no(
          'ours',
          options?.submit === true
            ? 'Stillmine didn’t say how this ended. It may still have been sent, so look before you ask again.'
            : 'Nobody answered in Stillmine.',
        )
        if (open.has(id))
          open.set(
            id,
            setTimeout(() => answer(id, late), now.waits - Date.now() + LISTENS),
          )
      } catch {
        answer(id, no('ours', 'Stillmine was updated. Load this page again.'))
      }
    })

    // They've come back to a page that the browser had kept. The wallet has long let go of what it asked.
    window.addEventListener('pageshow', ({ persisted }) => {
      if (persisted) for (const id of open.keys()) answer(id, no('ours', 'This page was left. Ask again.'))
    })

    chrome.runtime.onMessage.addListener((m: ToPage, _, reply) => {
      if (m?.kind === 'there') reply(open.has(m.id))
      if (m?.kind === 'answer') reply(answer(m.id, m.is))
    })
  },
})
