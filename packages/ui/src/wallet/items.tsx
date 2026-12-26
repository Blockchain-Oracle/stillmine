/** Collectibles: the ones this wallet holds, as Home shows them. */
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import type { Item } from '@stillmine/core/flow'
import { inNetwork } from '@stillmine/core/prefs'
import type { Collectible } from '@stillmine/core/read/collectibles'
import { short } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useAround } from '../data.tsx'
import { ChevronRight, Plus } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { useAroundWallet, useSaved, useWallet } from './bindings.tsx'
import { useOpen } from './frame.tsx'
import { itemName, Thumb } from './pieces.tsx'

export const itemPath = (i: Pick<Item, 'collection' | 'number'>) =>
  `/item/${i.collection}/${encodeURIComponent(i.number)}`
export const markOf = (network: Parameters<typeof inNetwork>[0], i: Pick<Item, 'collection' | 'id'>) =>
  inNetwork(network, i.collection, i.id)

/** Our server reads the whole public log for them, so the first look can take a while. */
export function useItems(when = true) {
  const { server } = useAroundWallet()
  const { network, owner, guard } = useSaved()
  return useQuery({
    queryKey: [network, owner, 'items'],
    queryFn: ({ signal }) => server.collectibles(network, { owner, guard }, signal),
    enabled: when,
    refetchInterval: (q) => (q.state.data?.looking ? 3_000 : 30_000),
  })
}

/** What they see, what somebody sent uninvited, and what they put away. */
export function useSorted() {
  const { network } = useSaved()
  const { prefs } = useWallet()
  const q = useItems()
  const all = q.data?.items ?? []
  const is = (list: string[], i: Item) => list.includes(markOf(network, i))
  /** Nobody here asked for it or kept it, so its name and its words could be an advert, or worse. */
  const stranger = (i: Collectible) => !i.asked && !is(prefs.keptItems, i)
  return {
    ...q,
    stranger,
    shown: all.filter((i) => !is(prefs.hiddenItems, i) && !stranger(i)),
    strange: all.filter((i) => !is(prefs.hiddenItems, i) && stranger(i)),
    hidden: all.filter((i) => is(prefs.hiddenItems, i)),
  }
}

export function ItemsGrid() {
  const { shown, strange, hidden, data, isError, isFetching, refetch } = useSorted()
  const { online } = useAround()
  const [unfolded, setUnfolded] = useState(false)
  const open = useOpen()
  if (!data)
    return isError || !online ? (
      <div className="wl-broken">
        <h2>{online ? t`Couldn’t load your collectibles` : t`You’re offline`}</h2>
        <p>
          <Trans>They’re still yours. This is only the list.</Trans>
        </p>
        {online && (
          <Button className="mt-4 !h-12 !w-auto" busy={isFetching} onClick={() => void refetch()}>
            {t`Try again`}
          </Button>
        )}
      </div>
    ) : (
      <ul className="wl-grid" role="status" aria-label={t`Loading your collectibles`}>
        {['a', 'b'].map((k) => (
          <li key={k}>
            <span className="ghost" />
          </li>
        ))}
      </ul>
    )
  return (
    <>
      {shown.length > 0 && (
        <ul className="wl-grid">
          {shown.map((i) => (
            <li key={i.collection + i.id}>
              <button type="button" onClick={() => open(itemPath(i))}>
                <Thumb item={i} />
                <span>{itemName(i)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!shown.length && !data.looking && (
        <div className="wl-broken">
          <h2>
            <Trans>No collectibles yet</Trans>
          </h2>
          <p>
            <Trans>Ones you get on Stellar show here.</Trans>
          </p>
        </div>
      )}
      {data.looking && (
        <p className="sc-say" role="status">
          <Trans>Still looking through Stellar</Trans>
        </p>
      )}
      {strange.length > 0 && (
        <>
          <button
            type="button"
            className="sc-row mt-4"
            aria-expanded={unfolded}
            onClick={() => setUnfolded(!unfolded)}
          >
            <span className="sc-what">
              <b>{t`New · ${strange.length}`}</b>
              <small>
                <Trans>Sent by someone you don’t know</Trans>
              </small>
            </span>
            <ChevronRight size={20} className={unfolded ? 'rotate-90' : ''} />
          </button>
          {/* No picture and no name until it's opened: either could be an advert, or worse. */}
          {unfolded && (
            <ul>
              {strange.map((i) => (
                <li key={i.collection + i.id}>
                  <button type="button" className="sc-row" onClick={() => open(itemPath(i))}>
                    <span className="sc-what">
                      <b>
                        <Trans>Unknown collectible</Trans>
                      </b>
                      <small>
                        <Trans>Collection {short(i.collection)}</Trans>
                      </small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {hidden.length > 0 && (
        <button type="button" className="wl-extra" onClick={() => open('/settings/hidden')}>
          <span>
            {plural(hidden.length, { one: '# hidden', other: '# hidden' })} · <u>{t`Show`}</u>
          </span>
        </button>
      )}
      <button type="button" className="wl-extra" onClick={() => open('/items/find')}>
        <Plus size={16} /> {t`Add one that’s missing`}
      </button>
    </>
  )
}
