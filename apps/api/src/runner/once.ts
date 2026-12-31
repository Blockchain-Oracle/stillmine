/** Work that has to be done some time, and never twice at once. What fails is tried again later, and later each time. */
import { log } from '../log.ts'

/** Seconds until something that didn't work is tried again, and then twice as long each time. */
const [AGAIN, AT_MOST] = [4, 120]
export const why = (e: unknown) => String((e as Error)?.message ?? e).slice(0, 200)

/** `said`: what a failure is called in the log. */
export function onceEach(said: string, network: string) {
  const busy = new Set<string>()
  const later = new Map<string, { at: number; wait: number }>()
  return async function once(what: string, work: () => Promise<unknown>) {
    if (busy.has(what) || (later.get(what)?.at ?? 0) > Date.now() / 1_000) return
    busy.add(what)
    try {
      await work()
      later.delete(what)
    } catch (e) {
      const wait = Math.min((later.get(what)?.wait ?? AGAIN / 2) * 2, AT_MOST)
      later.set(what, { at: Date.now() / 1_000 + wait, wait })
      log(said, { network, what, wait, why: why(e) })
    } finally {
      busy.delete(what)
    }
  }
}
