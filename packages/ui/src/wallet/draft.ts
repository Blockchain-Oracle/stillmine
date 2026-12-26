/** A payment being written, kept for a while so closing the wallet doesn't lose it. Never an approval. */
import { LINK } from '@stillmine/core/config'
import type { Item, Memo } from '@stillmine/core/flow'
import { holdsMoney } from '@stillmine/core/people/links'
import { memoFrom } from '@stillmine/core/send/check'
import { useSyncExternalStore } from 'react'

export interface Draft {
  /** What's in the box: an address, a name, or the start of one. */
  typed: string
  /** Who gets it, once that's known. */
  to: string
  amount: string
  coin: string
  memo: string
  /** How it travels. Missing: the way this exchange gets it from everyone else. */
  kind?: Memo['kind']
  /** It came with their name or their link, so it isn't changed by hand. */
  fixed?: boolean
  /** `ada*example.com`. */
  star?: string
  /** What they were told about this address, and answered. */
  said: { noMemo?: boolean; sure?: boolean; other?: boolean }
  /** A collectible, instead of a coin. */
  item?: Item
  /** By link, to nobody in particular: the days until it comes back. */
  link?: number
}
/** Nothing said about one address may count for the next one. */
const NOBODY = {
  ...{ typed: '', to: '', memo: '', kind: undefined, fixed: undefined, star: undefined, said: {} },
  link: undefined,
}
const EMPTY: Draft = { ...NOBODY, amount: '', coin: 'native', item: undefined }
const KEEP = 600_000
const name = (wallet: string) => `stillmine-draft-${wallet}`

let shown: { wallet: string; draft: Draft } | undefined
const watchers = new Set<() => void>()

function read(wallet: string): Draft {
  if (shown?.wallet === wallet) return shown.draft
  let draft = EMPTY
  try {
    const kept = JSON.parse(localStorage.getItem(name(wallet)) ?? 'null')
    if (kept && Date.now() - kept.at < KEEP) draft = { ...EMPTY, ...kept.draft }
  } catch {
    // Unreadable is the same as none.
  }
  shown = { wallet, draft }
  return draft
}

/** `wallet`: its id, so the same address on another network has its own. No change: a clean page. */
export function writeDraft(wallet: string, change?: Partial<Draft>) {
  const draft = change ? { ...read(wallet), ...change } : EMPTY
  shown = { wallet, draft }
  const kept = {
    ...draft,
    ...(holdsMoney(draft.typed) && { typed: '' }),
    ...(holdsMoney(draft.memo) && { memo: '' }),
  }
  if (change) localStorage.setItem(name(wallet), JSON.stringify({ draft: kept, at: Date.now() }))
  else localStorage.removeItem(name(wallet))
  for (const w of watchers) w()
}
/** They're about to pay money, so a collectible they were giving away is put down. What else was typed stays. */
export const aboutMoney = (wallet: string) => {
  if (read(wallet).item) writeDraft(wallet, { item: undefined })
}
/** Somebody else. The amount and the coin stay. */
export const writeWho = (wallet: string, to: string, more: Partial<Draft> = {}) =>
  writeDraft(wallet, { ...NOBODY, typed: more.star ?? to, to, ...more })

/** For whoever they send the link to. Only coins that everyone has room for go that way. */
export const writeLink = (wallet: string, goes: (coin: string) => boolean) => {
  const { coin, amount, link } = read(wallet)
  const same = goes(coin)
  const money = { coin: same ? coin : 'native', amount: same ? amount : '', item: undefined }
  writeDraft(wallet, { ...NOBODY, ...money, link: link ?? LINK.usual })
}

/** A memo that's known goes back in with its kind. Without it, a number could go out as text. */
export const withMemo = (m?: Memo): Partial<Draft> => (m ? { memo: m.value, kind: m.kind } : {})

/** The memo as it will be sent. `usual`: the kind this exchange gets from everyone else. */
export const memoIn = (d: Pick<Draft, 'memo' | 'kind'>, usual?: 'id' | 'text') =>
  d.kind === 'hash' && /^[0-9a-f]{64}$/i.test(d.memo)
    ? ({ kind: 'hash', value: d.memo } as const)
    : memoFrom(d.memo, d.kind === 'hash' ? undefined : (d.kind ?? usual))

const watch = (changed: () => void) => {
  watchers.add(changed)
  return () => watchers.delete(changed)
}
export const useDraft = (wallet: string) => useSyncExternalStore(watch, () => read(wallet))
