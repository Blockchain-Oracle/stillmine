/** Something being written, kept for a while so closing the wallet doesn't lose it. Never an approval. */
import { useSyncExternalStore } from 'react'

const KEEP = 600_000

/** `safe`: what of it may be stored. Each wallet has its own, by its id, so also the same address on another network. */
export function written<T extends object>(prefix: string, empty: T, safe = (w: T) => w) {
  const name = (wallet: string) => `${prefix}-${wallet}`
  let shown: { wallet: string; is: T } | undefined
  const watchers = new Set<() => void>()

  const read = (wallet: string): T => {
    if (shown?.wallet === wallet) return shown.is
    let is = empty
    try {
      const kept = JSON.parse(localStorage.getItem(name(wallet)) ?? 'null')
      if (kept && Date.now() - kept.at < KEEP) is = { ...empty, ...kept.draft }
    } catch {
      // Unreadable is the same as none.
    }
    shown = { wallet, is }
    return is
  }
  /** No change: a clean page. */
  const write = (wallet: string, change?: Partial<T>) => {
    const is = change ? { ...read(wallet), ...change } : empty
    shown = { wallet, is }
    if (change) localStorage.setItem(name(wallet), JSON.stringify({ draft: safe(is), at: Date.now() }))
    else localStorage.removeItem(name(wallet))
    for (const w of watchers) w()
  }
  const watch = (changed: () => void) => {
    watchers.add(changed)
    return () => watchers.delete(changed)
  }
  return { read, write, useIt: (wallet: string) => useSyncExternalStore(watch, () => read(wallet)) }
}
