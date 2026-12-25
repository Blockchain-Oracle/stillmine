/** The keys that open this wallet, as a list. What gets cut off, and what stays, is always chosen from here. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import type { Health, Saved } from '@stillmine/core/wallet'
import { ChevronRight, Key, Laptop, Lock, Phone } from '../../icons.tsx'
import { useHealth, useSaved } from '../bindings.tsx'
import { deviceKind, deviceName, thisDevice } from '../device.ts'
import { Ghost } from '../pieces.tsx'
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
  const words = h.keys.some((k) => saved.keys?.[k]?.is === 'words')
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
          note: words ? t`Maybe a device you lost` : t`A device, or your backup words`,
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

type Act = (k: Listed) => (() => void) | undefined
export const Keys = ({ list, act }: { list: Listed[]; act?: Act }) =>
  list.map((k) => {
    const press = act?.(k)
    return (
      <li key={k.key}>
        <button type="button" className="wl-row" disabled={!press} onClick={press}>
          <span className="wl-mark">
            <MarkOf k={k} />
          </span>
          <span className="wl-name">
            {k.name}
            <small>{k.note}</small>
          </span>
          {press ? <ChevronRight size={20} /> : k.tag && <span className="wl-end">{k.tag}</span>}
        </button>
      </li>
    )
  })

/** What will still open the wallet. Someone holding a lost phone may have added a key of their own before this. */
export const Stay = ({ list, onCut }: { list: Listed[]; onCut?: (key: string) => void }) => {
  const odd = onCut ? list.filter((k) => k.is === 'other') : []
  const sure = list.filter((k) => !odd.includes(k))
  return (
    <>
      {!!sure.length && (
        <section className="wl-latest" aria-label={t`These stay`}>
          <h2>
            <Trans>These stay</Trans>
          </h2>
          <ul>
            <Keys list={sure} />
          </ul>
        </section>
      )}
      {!!odd.length && (
        <section className="wl-latest" aria-label={t`Not yours?`}>
          <h2>
            <Trans>Not yours?</Trans>
          </h2>
          <ul className="wl-whole-lines">
            {odd.map((k) => (
              <li key={k.key} className="wl-row">
                <span className="wl-mark">
                  <Lock size={22} />
                </span>
                <span className="wl-name">
                  {k.name}
                  <small>{k.note}</small>
                </span>
                <button type="button" className="wl-pill" onClick={() => onCut?.(k.key)}>
                  <Trans>Cut off too</Trans>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
export const Waits = () => [132, 120].map((w) => <Ghost key={w} name={w} mark="wl-mark" plain />)

/** The same in the approved look: what still opens the wallet, or its outline until that was read. */
export const Staying = ({ list }: { list?: Listed[] }) => (
  <>
    <h2 className="sc-head">{t`These stay`}</h2>
    <ul className="sc-list" aria-busy={!list}>
      {list
        ? list.map((k) => (
            <li key={k.key} className="sc-row">
              <span className="sc-mark">
                <MarkOf k={k} />
              </span>
              <span className="sc-what">
                <b>{k.name}</b>
                <small>{k.note}</small>
              </span>
            </li>
          ))
        : [0, 1].map((n) => (
            <li key={n} className="sc-row">
              <span className="ghost sc-mark" />
              <span className="ghost" style={{ width: 120 - n * 16, height: 16 }} />
            </li>
          ))}
    </ul>
  </>
)
