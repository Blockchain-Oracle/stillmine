/** A payment being written, kept for a while so closing the wallet doesn't lose it. Never an approval. */
import { useSyncExternalStore } from 'react'

export interface Draft {
  to: string
  amount: string
  coin: string
}
const EMPTY: Draft = { to: '', amount: '', coin: 'native' }
const KEEP = 600_000
const name = (owner: string) => `stillmine-draft-${owner}`

let shown: { owner: string; draft: Draft } | undefined
const watchers = new Set<() => void>()

function read(owner: string): Draft {
  if (shown?.owner === owner) return shown.draft
  let draft = EMPTY
  try {
    const kept = JSON.parse(localStorage.getItem(name(owner)) ?? 'null')
    if (kept && Date.now() - kept.at < KEEP) draft = { to: kept.to, amount: kept.amount, coin: kept.coin }
  } catch {
    // Unreadable is the same as none.
  }
  shown = { owner, draft }
  return draft
}

export function writeDraft(owner: string, change?: Partial<Draft>) {
  const draft = change ? { ...read(owner), ...change } : EMPTY
  shown = { owner, draft }
  if (change) localStorage.setItem(name(owner), JSON.stringify({ ...draft, at: Date.now() }))
  else localStorage.removeItem(name(owner))
  for (const w of watchers) w()
}

const watch = (changed: () => void) => {
  watchers.add(changed)
  return () => watchers.delete(changed)
}
export const useDraft = (owner: string) => useSyncExternalStore(watch, () => read(owner))
