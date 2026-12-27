/** Collectibles, as the phone's Home shows them. The website has a wall of its own under the same name. */
import { plural, t } from '@lingui/core/macro'
import { short } from '@stillmine/core/words'
import { useState } from 'react'
import { useAround } from '../../../../../packages/ui/src/data.tsx'
import { ChevronRight, Plus } from '../../../../../packages/ui/src/icons.tsx'
import { Button } from '../../../../../packages/ui/src/parts.tsx'
import { useOpen } from '../../../../../packages/ui/src/wallet/frame.tsx'
import { itemPath, useSorted } from '../../../../../packages/ui/src/wallet/items.ts'
import { itemName, Thumb } from '../../../../../packages/ui/src/wallet/pieces.tsx'

export function Wall() {
  const { shown, strange, hidden, data, isError, isFetching, refetch } = useSorted()
  const { online } = useAround()
  const [unfolded, setUnfolded] = useState(false)
  const open = useOpen()
  if (!data)
    return isError || !online ? (
      <div className="wl-broken">
        <h2>{online ? t`Couldn’t load your collectibles` : t`You’re offline`}</h2>
        <p>{t`They’re still yours. This is only the list.`}</p>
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
          <h2>{t`No collectibles yet`}</h2>
          <p>{t`Ones you get on Stellar show here.`}</p>
        </div>
      )}
      {data.looking && (
        <p className="sc-say" role="status">
          {t`Still looking through Stellar`}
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
              <small>{t`Sent by someone you don’t know`}</small>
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
                      <b>{t`Unknown collectible`}</b>
                      <small>{t`Collection ${short(i.collection)}`}</small>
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
