/**
 * Collectibles on Home: a wall with every picture in its own shape. One that's pressed grows into its own page. The
 * phone's app has its own list under the same name.
 */
import { plural, t } from '@lingui/core/macro'
import type { Collectible } from '@stillmine/core/read/collectibles'
import { short } from '@stillmine/core/words'
import { useState } from 'react'
import { flushSync } from 'react-dom'
import { useAround } from '../data.tsx'
import { Caret, Plus } from '../icons/bold.tsx'
import { Button } from '../parts.tsx'
import { useSaved } from './bindings.tsx'
import { useKept, useOpen } from './frame.tsx'
import { Picture } from './item-picture.tsx'
import { itemPath, markOf, useSorted } from './items.ts'
import { itemName } from './pieces.tsx'
import { travels } from './travel.ts'
import './wall.css'

/** Up to this many, they see all of them at a glance and there's nothing to pick from. */
const GLANCE = 6
/** The one they opened last. Coming back, it's the one that goes to its place again. */
let last = ''

export function Wall() {
  const { shown, strange, hidden, data, isError, isFetching, refetch } = useSorted()
  const { network } = useSaved()
  const { online } = useAround()
  const [only, setOnly] = useKept('wall', '')
  const [folds, setFolds] = useKept<boolean | undefined>('new', undefined)
  const [travelling, setTravelling] = useState(last)
  const open = useOpen()
  const adds = () => open('/items/find')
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
      <ul className="wa" role="status" aria-label={t`Loading your collectibles`}>
        {['a', 'b'].map((k) => (
          <li key={k}>
            <span className="wa-place">
              <span className="pc ghost" />
            </span>
          </li>
        ))}
      </ul>
    )
  const by = new Map<string, Collectible[]>()
  for (const i of shown) by.set(i.collection, [...(by.get(i.collection) ?? []), i])
  const sets = [...by.values()]
  const many = sets.length > 1
  const picks = many && shown.length > GLANCE
  /** The only ones there are don't wait behind a fold. */
  const unfolded = folds ?? !shown.length
  const picked = picks && sets.some(([i]) => i?.collection === only)
  const hung = picked ? shown.filter((i) => i.collection === only) : shown
  const goes = (i: Collectible) => {
    last = markOf(network, i)
    // Its name has to be on it before the browser looks where it was.
    flushSync(() => setTravelling(last))
    travels(() => open(itemPath(i)))
  }
  const one = (i: Collectible, covered?: boolean) => (
    <li key={i.collection + i.id}>
      <button type="button" onClick={() => goes(i)}>
        <span className="wa-place">
          <Picture of={i} covered={!!covered} travels={travelling === markOf(network, i)} />
        </span>
        <b>{covered ? t`Unknown collectible` : <bdi>{itemName(i)}</bdi>}</b>
        {(covered || (many && !picked)) && (
          <small>
            <bdi>{covered || !i.from ? short(i.collection) : i.from.slice(0, 60)}</bdi>
          </small>
        )}
      </button>
    </li>
  )
  return (
    <>
      {picks && (
        <fieldset className="wa-sets" aria-label={t`Collections`}>
          <button type="button" aria-pressed={!picked} onClick={() => setOnly('')}>
            {t`All`}
          </button>
          {sets.map((all) => {
            const [i] = all
            if (!i) return null
            const name = i.from?.slice(0, 40) ?? short(i.collection)
            return (
              <button
                key={i.collection}
                type="button"
                aria-pressed={picked && only === i.collection}
                aria-label={`${name}, ${all.length}`}
                onClick={() => setOnly(i.collection)}
              >
                <span className="pc-in">
                  <Picture of={i} />
                </span>
                <bdi>{name}</bdi> <i>{all.length}</i>
              </button>
            )
          })}
        </fieldset>
      )}
      {!shown.length && !strange.length && (
        <div className="wl-broken">
          {data.looking ? (
            <p role="status">{t`Still looking through Stellar`}</p>
          ) : (
            <>
              <h2>{t`No collectibles yet`}</h2>
              <p>{t`Ones you get on Stellar show here.`}</p>
            </>
          )}
        </div>
      )}
      <ul className="wa">
        {hung.map((i) => one(i))}
        {/* An empty place on the wall. */}
        <li key="add">
          <button type="button" onClick={adds}>
            <span className="wa-place">
              <span className="pc wa-empty">
                <Plus size={24} />
              </span>
            </span>
            <b>{t`Add one that’s missing`}</b>
          </button>
        </li>
      </ul>
      {data.looking && shown.length > 0 && (
        <p className="sc-say" role="status">{t`Still looking through Stellar`}</p>
      )}
      {strange.length > 0 && (
        <>
          <button
            type="button"
            className="sc-row wa-new"
            aria-expanded={unfolded}
            onClick={() => setFolds(!unfolded)}
          >
            <span className="sc-what">
              <b>{t`New · ${strange.length}`}</b>
              <small>{t`Sent by someone you don’t know`}</small>
            </span>
            <Caret size={18} />
          </button>
          {/* No picture and no name until it's opened: either could be an advert, or worse. */}
          {unfolded && <ul className="wa">{strange.map((i) => one(i, true))}</ul>}
        </>
      )}
      {hidden.length > 0 && (
        <button type="button" className="wl-extra" onClick={() => open('/settings/hidden')}>
          <span>
            {plural(hidden.length, { one: '# hidden', other: '# hidden' })} · <u>{t`Show`}</u>
          </span>
        </button>
      )}
    </>
  )
}
