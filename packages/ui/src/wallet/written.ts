/** Something being written, kept for a while so closing the wallet doesn't lose it. Never an approval. */
import { useSyncExternalStore } from 'react'

const KEEP = 600_000

/** Unless it's too old. Unreadable is the same as none. */
const fresh = (text: string | null) => {
  try {
    const kept = JSON.parse(text ?? 'null')
    return kept && Date.now() - kept.at < KEEP ? kept : undefined
  } catch {
    return undefined
  }
}

/** `safe`: what of it may be stored. Each wallet has its own, by its id, so also the same address on another network. */
export function written<T extends object>(prefix: string, empty: T, safe = (w: T) => w) {
  const name = (wallet: string) => `${prefix}-${wallet}`
  let shown: { wallet: string; is: T } | undefined
  const watchers = new Set<() => void>()

  // What's too old to use is also too old to keep.
  try {
    for (const key of Object.keys(localStorage))
      if (key.startsWith(`${prefix}-`) && !fresh(localStorage.getItem(key))) localStorage.removeItem(key)
  } catch {
    // A browser that keeps nothing.
  }

  const read = (wallet: string): T => {
    if (shown?.wallet === wallet) return shown.is
    let is = empty
    try {
      const kept = fresh(localStorage.getItem(name(wallet)))
      if (kept) is = { ...empty, ...kept.draft }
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
