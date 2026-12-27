/** What everything that opens an address shares: only one at a time on this device, and a passkey that can be called off. */

/** Held by the one window that has an address open, or is about to. */
export const CHANGING = 'stillmine-changing'

/** The phone app is one window and has nothing to ask for a turn, so it's kept here: the last one that's in the line. */
const here = new Map<string, Promise<unknown>>()
async function held<T>(name: string, work: () => Promise<T>): Promise<T> {
  const mine = work()
  here.set(name, mine)
  try {
    return await mine
  } finally {
    if (here.get(name) === mine) here.delete(name)
  }
}

/** One at a time on this device. On Stellar two can meet, and the engine sorts that out. */
export async function alone<T>(work: () => Promise<T>, name = CHANGING): Promise<T> {
  const locks = globalThis.navigator?.locks
  const { Unfinished } = await import('../make/index.ts')
  if (!locks) {
    if (here.has(name)) throw new Unfinished({ code: 'busy', detail: 'other-window' })
    return held(name, work)
  }
  return locks.request(name, { ifAvailable: true }, (mine) => {
    if (!mine) throw new Unfinished({ code: 'busy', detail: 'other-window' })
    return work()
  })
}

/** The same, and it waits for its turn: until the window that's at it is done, or was closed in the middle of it. */
export const inTurn = async (name: string, work: () => Promise<void>): Promise<void> =>
  globalThis.navigator?.locks
    ? void (await navigator.locks.request(name, work))
    : held(name, () => (here.get(name) ?? Promise.resolve()).catch(() => undefined).then(work))

/** Ends with the page, but only until the passkey has answered. */
export function whileAsking(page?: AbortSignal) {
  const asking = new AbortController()
  const left = () => asking.abort()
  if (page?.aborted) left()
  page?.addEventListener('abort', left)
  return { asking: asking.signal, answered: () => page?.removeEventListener('abort', left) }
}
