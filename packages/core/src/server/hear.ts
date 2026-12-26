/** Asking our server how it's going with a wallet on a phone. */
import type { NetworkId } from '../config/index.ts'
import type { OnPhone, OurServer } from './index.ts'

export const PACE = 1_000
export const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
const over = (s: AbortSignal) => new Promise((done) => s.addEventListener('abort', done, { once: true }))

/** At the next turn, or the moment they're back. A question from before they left is asked again. */
export async function hear(server: OurServer, network: NetworkId, id: string): Promise<OnPhone> {
  const page = globalThis.document
  let back = new AbortController()
  const seen = () => void (page.hidden || back.abort())
  page?.addEventListener('visibilitychange', seen)
  try {
    await Promise.race([wait(PACE), over(back.signal)])
    for (;;) {
      back = new AbortController()
      try {
        return await server.phones.at(network, id, back.signal)
      } catch (e) {
        if (!back.signal.aborted) throw e
      }
    }
  } finally {
    page?.removeEventListener('visibilitychange', seen)
  }
}
