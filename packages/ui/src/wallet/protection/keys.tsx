/** The keys that open this wallet, as a list. What gets cut off, and what stays, is always chosen from here. */
import type { Health, Saved } from '@stillmine/core/wallet'
import { ChevronRight, Key, Lock } from '../../icons.tsx'
import { useHealth, useSaved } from '../bindings.tsx'
import { Ghost } from '../pieces.tsx'
import { on } from './says.ts'

export interface Listed {
  key: string
  name: string
  note: string
  /** `other`: nobody told this device what it is, so it could be backup words. */
  is: 'here' | 'words' | 'device' | 'old' | 'other'
  /** The start of this device's key, to find it in another one's list. */
  tag?: string
}
/** This device first, then whatever nobody can name: that's the one to look at. */
export function listed(h: Health, saved: Saved): Listed[] {
  const rank = { here: 0, other: 1, old: 2, words: 3, device: 4 }
  const words = h.keys.some((k) => saved.keys?.[k]?.is === 'words')
  const all = h.keys
    .map((key): Listed => {
      const known = saved.keys?.[key]
      if (key === saved.key)
        return { key, is: 'here', name: 'This device', note: 'And any sharing its passkey' }
      if (!known)
        return {
          ...{ key, is: 'other', name: 'Another key' },
          note: words ? 'Maybe a device you lost' : 'A device, or your backup words',
        }
      if (known.is === 'words')
        return { key, is: 'words', name: 'Backup words', note: known.at ? `Saved ${on(known.at)}` : 'Saved' }
      if (known.old) return { key, is: 'old', name: 'Old passkey', note: `Replaced ${on(known.at)}` }
      return {
        key,
        is: 'device',
        name: known.on ?? 'Another device',
        note: known.at ? `Added ${on(known.at)}` : 'Added before this device',
      }
    })
    .sort((a, b) => rank[a.is] - rank[b.is])
  const start = (k: Listed) => k.key.slice(0, 4)
  return all.map((k) => {
    if (k.is === 'here') return { ...k, ...(others(all).length && { tag: start(k) }) }
    // Two phones added on one day look the same. Each shows the same letters beside "This device".
    const twin = all.some((o) => o !== k && o.name === k.name && o.note === k.note)
    return twin ? { ...k, note: `${k.note} · ${start(k)}` } : k
  })
}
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
  }
}

type Act = (k: Listed) => (() => void) | undefined
/** `end`: words for what pressing does, where an arrow would promise a page. */
export const Keys = ({ list, act, end }: { list: Listed[]; act?: Act; end?: string }) =>
  list.map((k) => {
    const press = act?.(k)
    return (
      <li key={k.key}>
        <button type="button" className="wl-row" disabled={!press} onClick={press}>
          <span className="wl-mark">{k.is === 'words' ? <Key size={22} /> : <Lock size={22} />}</span>
          <span className="wl-name">
            {k.name}
            <small>{k.note}</small>
          </span>
          {press ? (
            end ? (
              <span className="wl-end">{end}</span>
            ) : (
              <ChevronRight size={20} />
            )
          ) : (
            k.tag && <span className="wl-end">{k.tag}</span>
          )}
        </button>
      </li>
    )
  })

/** What will still open the wallet. Someone holding a lost phone may have added a key of their own before this. */
export const Stay = ({ list, onCut }: { list: Listed[]; onCut?: (key: string) => void }) => (
  <section className="wl-latest" aria-label="These stay">
    <h2>These stay</h2>
    <ul>
      <Keys
        list={onCut ? list.map((k) => (k.is === 'other' ? { ...k, note: 'Not yours?' } : k)) : list}
        act={(k) => (onCut && k.is === 'other' ? () => onCut(k.key) : undefined)}
        end="Cut off too"
      />
    </ul>
  </section>
)
export const Waits = () => [132, 120].map((w) => <Ghost key={w} name={w} mark="wl-mark" plain />)
