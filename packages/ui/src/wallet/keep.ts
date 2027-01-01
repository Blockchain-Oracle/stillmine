/** What the browser remembers for the wallet. Apart from the saved balances, so clearing those never loses this. */
import type { Action, Store } from '@stillmine/core/flow'
import { isRunning, needsLastLook } from '@stillmine/core/flow'
import type { Keep, Kept } from '@stillmine/core/wallet'
import { createStore, del, get, set, update, values } from 'idb-keyval'
import { KEPT_IN } from './kept-in.ts'

const [wallet, actions] = [createStore(...KEPT_IN[0]), createStore(...KEPT_IN[1])]

export const browserKeep: Keep = {
  read: () => get<Kept>('wallet', wallet),
  async write(k) {
    // Ask the browser not to throw this away when the disk gets full. It may say no; nothing here is the only copy.
    void navigator.storage?.persist?.().catch(() => undefined)
    await set('wallet', k, wallet)
  },
}

/** Settled ones are in Stellar's own history by then, so they don't need to stay. */
const WEEK = 7 * 24 * 60 * 60 * 1_000
/** Money that's still behind a link: this device holds the papers that bring it home, so it stays until that's over. */
const waits = (a: Action) => !!a.job.link && !a.emptied && a.state === 'done' && Date.now() - a.at < 10 * WEEK

export const browserActions: Store = {
  async all() {
    const all = await values<Action>(actions)
    const old = all.filter((a) => !isRunning(a) && !needsLastLook(a) && !waits(a) && Date.now() - a.at > WEEK)
    await Promise.all(old.map((a) => del(a.id, actions)))
    return all.filter((a) => !old.includes(a))
  },
  // Another window may have tried it again since, and that later try is never written over by what came before.
  save: (a) => update<Action>(a.id, (kept) => (kept && kept.until > a.until ? kept : a), actions),
}
