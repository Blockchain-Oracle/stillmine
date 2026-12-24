/** Reaching places the wallet's own page may not: through a small page that holds nothing. See `outside.html`. */
import type { Reach } from '@stillmine/core/reach'

interface Answer {
  status?: number
  text?: string
  block?: string | null
  why?: string
}
let frame: Promise<Window> | undefined

function open(): Promise<Window> {
  frame ??= new Promise((done, failed) => {
    const f = document.createElement('iframe')
    f.src = '/outside.html'
    // Not even our own storage: to the browser it's a stranger's page.
    f.sandbox.add('allow-scripts')
    f.hidden = true
    f.title = ''
    f.setAttribute('aria-hidden', 'true')
    const gone = setTimeout(() => {
      f.remove()
      frame = undefined
      failed(new Error('No way out'))
    }, 8_000)
    const ready = (e: MessageEvent) => {
      if (e.source !== f.contentWindow || e.data !== 'outside-ready') return
      window.removeEventListener('message', ready)
      clearTimeout(gone)
      done(f.contentWindow as Window)
    }
    window.addEventListener('message', ready)
    document.body.append(f)
  })
  return frame
}

export const throughFrame: Reach = async (url, init = {}) => {
  const to = await open()
  init.signal?.throwIfAborted()
  const answer = await new Promise<Answer>((done, failed) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = (e: MessageEvent<Answer>) => done(e.data)
    init.signal?.addEventListener('abort', () => failed(init.signal?.reason), { once: true })
    // It has no address of its own to name, so "*". What's asked is an address on the web, never a secret.
    to.postMessage({ url, method: init.method, body: init.body }, '*', [port2])
  })
  if (answer.status === undefined) throw new TypeError(answer.why ?? 'No answer')
  // A 204 may not have a body, and nothing here needs one.
  const body = answer.status === 204 || answer.status === 304 ? null : answer.text
  return new Response(body, {
    status: answer.status,
    headers: { 'content-type': 'application/json', ...(answer.block && { 'latest-ledger': answer.block }) },
  })
}
