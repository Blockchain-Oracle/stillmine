import type { Keep, Kept } from './index.ts'

export const EMPTY: Kept = { wallets: [], used: 0 }

/**
 * What this device keeps, shared by every window that's open. A window's own copy may be old, so each change reads
 * first and touches only its own part. Saving a whole old copy would wipe what another window has just added.
 */
export function shared(keep: Keep) {
  let last = EMPTY
  let queue: Promise<unknown> = Promise.resolve()
  /** One at a time, across windows where the browser can do that. */
  const turn = <T>(work: () => Promise<T>): Promise<T> => {
    const locks = globalThis.navigator?.locks
    if (locks) return locks.request('stillmine-kept', work)
    const next = queue.then(work, work)
    queue = next.catch(() => {})
    return next
  }
  return {
    /** As this window last saw it. */
    get: () => last,
    read: () =>
      turn(async () => {
        // What can't be read right now isn't gone. One of these may be an address that's open and has to be closed.
        last = await keep.read().then(
          (k) => k ?? EMPTY,
          () => last,
        )
        return last
      }),
    /** Fails if what's there can't be read: guessing would wipe it. */
    change: (f: (k: Kept) => Kept) =>
      turn(async () => {
        last = f((await keep.read()) ?? EMPTY)
        await keep.write(last)
      }),
  }
}
