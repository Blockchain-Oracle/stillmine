/** Asking our server how it's going with a wallet on a phone. */
import type { NetworkId } from '../config/index.ts'
import type { OnPhone, OurServer } from './index.ts'

export const PACE = 1_000
export const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
const over = (s: AbortSignal) =>
  new Promise<void>((done) =>
    s.aborted ? done() : s.addEventListener('abort', () => done(), { once: true }),
  )

/** Asks, and asks again the moment they're back: a phone stops a page, and whatever it was asking just then. */
export async function steady<T>(ask: (s: AbortSignal) => Promise<T>, signal?: AbortSignal): Promise<T> {
  const page = globalThis.document
  let back = new AbortController()
  const seen = () => void (page.hidden || back.abort())
  const stop = () => back.abort()
  page?.addEventListener('visibilitychange', seen)
  signal?.addEventListener('abort', stop)
  try {
    for (;;) {
      signal?.throwIfAborted()
      back = new AbortController()
      try {
        return await ask(back.signal)
      } catch (e) {
        if (!back.signal.aborted) throw e
      }
    }
  } finally {
    page?.removeEventListener('visibilitychange', seen)
    signal?.removeEventListener('abort', stop)
  }
}

/** Until so much time is over, or they're back. */
export async function pause(ms: number, signal?: AbortSignal) {
  const page = globalThis.document
  const back = new AbortController()
  const seen = () => void (page.hidden || back.abort())
  page?.addEventListener('visibilitychange', seen)
  await Promise.race([wait(ms), over(back.signal), ...(signal ? [over(signal)] : [])])
  page?.removeEventListener('visibilitychange', seen)
}

/** At the next turn, or the moment they're back. A question from before they left is asked again. */
export async function hear(server: OurServer, network: NetworkId, id: string): Promise<OnPhone> {
  await pause(PACE)
  return steady((s) => server.phones.at(network, id, s))
}
