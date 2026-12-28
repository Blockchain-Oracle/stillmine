/** The keys that open this wallet, as a list. What gets cut off, and what stays, is always chosen from here. */

import { t } from '@lingui/core/macro'
import type { Health, Saved } from '@stillmine/core/wallet'
import { useHealth, useSaved } from '../bindings.tsx'
import { deviceKind, deviceName, thisDevice } from '../device.ts'
import { on } from './says.ts'

export interface Listed {
  key: string
  name: string
  note: string
  /** `other`: nobody told this device what it is, so it could be backup words. */
  is: 'here' | 'words' | 'device' | 'old' | 'other'
  /** What it is, when it said so itself. */
  kind?: 'phone' | 'laptop'
  /** The start of this device's key, to find it in another one's list. */
  tag?: string
}
/** This device first, then whatever nobody can name: that's the one to look at. */
export function listed(h: Health, saved: Saved): Listed[] {
  const rank = { here: 0, other: 1, old: 2, words: 3, device: 4 }
  const all = h.keys
    .map((key): Listed => {
      const known = saved.keys?.[key]
      if (key === saved.key)
        return {
          ...{ key, is: 'here', name: t`This device`, note: t`And any sharing its passkey` },
          kind: deviceKind(thisDevice()),
        }
      if (!known)
        return {
          ...{ key, is: 'other', name: t`Another key` },
          // Also when this device knows some words: another one can have saved newer ones.
          note: t`A device, or your backup words`,
        }
      if (known.is === 'words')
        return {
          key,
          is: 'words',
          name: t`Backup words`,
          note: known.at ? t`Saved ${on(known.at)}` : t`Saved`,
        }
      if (known.old) return { key, is: 'old', name: t`Old passkey`, note: t`Replaced ${on(known.at)}` }
      return {
        key,
        is: 'device',
        ...(known.on
          ? { name: deviceName(known.on), kind: deviceKind(known.on) }
          : { name: t`Another device` }),
        note: known.at ? t`Added ${on(known.at)}` : t`Added before this device`,
      }
    })
    .sort((a, b) => rank[a.is] - rank[b.is])
  const start = (k: Listed) => k.key.slice(0, 4)
  // Two phones added on one day look the same. Each shows the same letters beside "This device".
  const twins = (k: Listed) => all.some((o) => o !== k && o.name === k.name && o.note === k.note)
  const some = all.some(twins)
  return all.map((k) => {
    if (k.is === 'here') return { ...k, ...(some && { tag: start(k) }) }
    const twin = twins(k)
    return twin ? { ...k, note: `${k.note} · ${start(k)}` } : k
  })
}
export const namesOf = (list: Listed[] = []) => list.map((k) => k.key).join()
export const others = (all: Listed[]) => all.filter((k) => k.is !== 'here' && k.is !== 'words')

/**
 * Every key, read while the page is open. A saved answer draws the page at once, but nothing is cut off on its word:
 * a real device added since would go, or a stranger's would stay. `sure` says it has been read.
 */
export function useKeys() {
  const saved = useSaved()
  const { data, isError, isFetchedAfterMount, refetch } = useHealth('always')
  return {
    all: data && listed(data, saved),
    /** In the guard's own order, the oldest first. */
    order: data?.keys ?? [],
    sure: !!data && isFetchedAfterMount && !isError,
    isError,
    again: () => void refetch(),
    changed: () => changed(refetch, data),
  }
}
/**
 * Reads the list once more, right before something is cut off: another device can have let one in since. Says why it
 * can't go on, if it can't. By then the new one's row is on the page.
 */
export async function changed(read: () => Promise<{ data?: Health; isError: boolean }>, seen?: Health) {
  const now = await read()
  if (now.isError || !now.data) return t`Couldn’t reach Stellar.`
  return now.data.keys.every((k) => seen?.keys.includes(k))
    ? undefined
    : t`A key was added just now. Look at the list again.`
}

/** This device first, then whatever nobody can name, and the paper after the devices. */
const RANK: Record<Listed['is'], number> = { here: 0, other: 1, old: 2, device: 3, words: 4 }
export const ranked = (all: Listed[] | undefined) => all?.toSorted((a, b) => RANK[a.is] - RANK[b.is])
