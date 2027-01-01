/**
 * A page apart at our website's address, where the wallet was before it had its own. It hands over what this browser
 * kept for it there: only to the wallet's address, and only when that asks. `brought.ts` is the other side.
 */
import { createHash } from 'node:crypto'
import { WALLET } from '../packages/core/src/config/links.ts'

/** Runs in that page, so it can't use anything from here. */
function moved(to: string) {
  const ask = <T>(r: IDBRequest<T>) =>
    new Promise<T>((done, no) => {
      r.onsuccess = () => done(r.result)
      r.onerror = () => no(r.error)
    })
  const opened = (name: string) =>
    new Promise<IDBDatabase | undefined>((done) => {
      const r = indexedDB.open(name)
      // There never was one. Asking mustn't make it.
      r.onupgradeneeded = () => r.transaction?.abort()
      r.onsuccess = () => done(r.result)
      r.onerror = () => done(undefined)
    })
  addEventListener('message', async (e: MessageEvent) => {
    const [port] = e.ports
    if (e.origin !== to || e.source !== parent || !port) return
    const { stores, over } = e.data as { stores: [string, string][]; over: boolean }
    try {
      if (over) for (const [name] of stores) indexedDB.deleteDatabase(name)
      const kept = []
      for (const [name, store] of over ? [] : stores) {
        const db = await opened(name)
        if (!db) continue
        if (db.objectStoreNames.contains(store)) {
          const all = db.transaction(store).objectStore(store)
          const [keys, values] = await Promise.all([ask(all.getAllKeys()), ask(all.getAll())])
          kept.push([name, keys.map((key, i) => [key, values[i]])])
        }
        db.close()
      }
      port.postMessage({ kept, says: over ? [] : Object.entries(localStorage) })
    } catch (why) {
      port.postMessage({ why: String(why) })
    }
  })
  parent.postMessage('stillmine-moved', to)
}

const script = `(${moved.toString()})(${JSON.stringify(WALLET)})`
const hash = createHash('sha256').update(script).digest('base64')
export const movedPage = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash}'"><script>${script}</script>`
