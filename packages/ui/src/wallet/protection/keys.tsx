/** The keys that open this wallet, as a list. What gets cut off, and what stays, is always chosen from here. */

import { t } from '@lingui/core/macro'
import type { Health, Saved } from '@stillmine/core/wallet'
import { Laptop, Phone } from '../../icons/more.tsx'
import { Key, Lock } from '../../icons.tsx'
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

/** What it looks like, when it's known. A padlock is a key nobody can name. */
const MarkOf = ({ k }: { k: Listed }) =>
  k.is === 'words' ? (
    <Key size={22} />
  ) : k.kind === 'laptop' ? (
    <Laptop size={22} />
  ) : k.kind || k.is === 'device' ? (
    <Phone size={22} />
  ) : (
    <Lock size={22} />
  )

const Said = ({ k }: { k: Listed }) => (
  <>
    <span className="sc-mark">
      <MarkOf k={k} />
    </span>
    <span className="sc-what">
      <b>{k.name}</b>
      <small>{k.note}</small>
    </span>
  </>
)

/** `act`: what pressing one does, if anything. */
export const Keys = ({ list, act }: { list: Listed[]; act?: (k: Listed) => (() => void) | undefined }) =>
  list.map((k) => {
    const press = act?.(k)
    return (
      <li key={k.key}>
        {press ? (
          <button type="button" className="sc-row" onClick={press}>
            <Said k={k} />
          </button>
        ) : (
          <div className="sc-row">
            <Said k={k} />
            {k.tag && <b>{k.tag}</b>}
          </div>
        )}
      </li>
    )
  })

/** Their outline, until Stellar was read. */
export const Waits = () =>
  [120, 104].map((width) => (
    <li key={width} className="sc-row">
      <span className="ghost sc-mark" />
      <span className="ghost" style={{ width, height: 16 }} />
    </li>
  ))

/**
 * What will still open the wallet, or its outline until that was read. `onCut`: someone holding a lost phone may have
 * added a key of their own before this, so what nobody can name can go too.
 */
export const Staying = ({ list, onCut }: { list?: Listed[]; onCut?: (key: string) => void }) => {
  const odd = (onCut && list?.filter((k) => k.is === 'other')) || []
  const sure = list?.filter((k) => !odd.includes(k))
  return (
    <>
      {(!sure || !!sure.length) && (
        <section>
          <h2 className="sc-head">{t`These stay`}</h2>
          <ul className="sc-list" aria-busy={!sure}>
            {sure ? <Keys list={sure} /> : <Waits />}
          </ul>
        </section>
      )}
      {!!odd.length && (
        <section>
          <h2 className="sc-head">{t`Not yours?`}</h2>
          <ul className="sc-list">
            {odd.map((k) => (
              <li key={k.key} className="sc-row">
                <Said k={k} />
                <button type="button" className="wl-pill" onClick={() => onCut?.(k.key)}>
                  {t`Cut off too`}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
