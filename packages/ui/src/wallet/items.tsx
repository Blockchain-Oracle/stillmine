/** Collectibles: the ones this wallet holds, one of them up close, and the permission to send from a collection. */
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { isContract } from '@stillmine/core/address'
import { type Item, isRunning, paidTo } from '@stillmine/core/flow'
import { inNetwork } from '@stillmine/core/prefs'
import type { Collectible } from '@stillmine/core/read/collectibles'
import { short } from '@stillmine/core/words'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Redirect, useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { ArrowUp, ChevronRight, FaceId, Plus } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { useAroundWallet, useCalled, useSaved, useWallet } from './bindings.tsx'
import { writeWho } from './draft.ts'
import { Title, useBack, useFollow, useOpen, useWhileHere } from './frame.tsx'
import { usePasskey } from './outside.tsx'
import { Fact, Facts, itemName, offline, Tag, TextButton, Thumb, unasked, Waiting, Wrong } from './pieces.tsx'
import { Own, useStands } from './protection/own.tsx'
import { Scene } from './scene.tsx'

export const itemPath = (i: Pick<Item, 'collection' | 'number'>) =>
  `/item/${i.collection}/${encodeURIComponent(i.number)}`
const markOf = (network: Parameters<typeof inNetwork>[0], i: Pick<Item, 'collection' | 'id'>) =>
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

export function ItemPage({ collection, number }: { collection: string; number: string }) {
  const { wallet, server } = useAroundWallet()
  const { network, id, owner, guard } = useSaved()
  const { online } = useAround()
  const { data, hidden, stranger, isError, isFetching, refetch } = useSorted()
  const { actions } = useWallet()
  const called = useCalled()
  const follow = useFollow()
  const stands = useStands()
  const [, go] = useLocation()
  const open = useOpen()
  /** To the tab they came from. */
  const back = useBack('/', { seeing: 'items' })
  const i = data?.items.find((x) => x.collection === collection && x.number === number)
  const allowed = useAllowed(i)
  const gives = allowed.data
  // Its own payment is still being carried out, so it's not to give again.
  const going = actions.find(
    (a) =>
      isRunning(a) &&
      a.what.kind === 'give' &&
      a.what.item.collection === collection &&
      a.what.item.id === i?.id,
  )
  // A list that couldn't be read again proves nothing about what's not on it.
  const gone = data && !isError && online
  if (!i && (data?.looking || (!data && !isError && online)))
    return (
      <Own step="opening" onBack={back}>
        <Waiting label={t`Loading your collectibles`} of={[132, 96]} />
      </Own>
    )
  if (!i)
    return (
      <Own step="gone" onBack={back}>
        <Title className="sc-title">{gone ? t`It’s not in this wallet` : t`Couldn’t load it`}</Title>
        <p className="sc-say">
          {gone ? t`If it was sent, Activity shows where.` : t`It’s still yours. This is only the list.`}
        </p>
        <div className="sc-foot">
          <Wrong>{!online && offline()}</Wrong>
          {gone ? (
            <Button onClick={() => go('/activity')}>{t`See Activity`}</Button>
          ) : (
            <Button busy={isFetching && online} disabled={!online} onClick={() => void refetch()}>
              {t`Try again`}
            </Button>
          )}
        </div>
      </Own>
    )
  const mark = markOf(network, i)
  const away = hidden.includes(i)
  /** The picture is here because they opened it. */
  const strange = stranger(i)
  /** Back where it was. A stranger's is still a stranger's. */
  const unhide = () =>
    wallet.prefer((p) => ({ hiddenItems: p.hiddenItems.filter((x) => x !== mark) })).then(back)
  /** `keep`: it's shown with the others from now on. */
  const sort = (keep: boolean) => {
    // Our server lists what they chose first, however many strangers send. This device remembers it either way.
    if (keep) void server.findCollectible(network, { owner, guard }, { collection, number }).catch(() => 0)
    return wallet
      .prefer((p) => ({
        keptItems: keep ? [...new Set([...p.keptItems, mark])] : p.keptItems.filter((x) => x !== mark),
        hiddenItems: keep ? p.hiddenItems.filter((x) => x !== mark) : [...new Set([...p.hiddenItems, mark])],
      }))
      .then(back)
  }
  const send = () => {
    writeWho(id, '', { item: i, amount: '' })
    open('/send')
  }
  return (
    <Scene
      state={stands}
      onBack={back}
      held={<Picture of={strange ? { ...i, name: undefined } : i} />}
      // Under a picture there's nothing to say about the money.
      chip={<></>}
    >
      <Title className="sc-title">{strange ? t`Unknown collectible` : itemName(i)}</Title>
      {strange ? (
        <div className="sc-under">
          <Wrong>{unasked()}</Wrong>
        </div>
      ) : (
        i.about && (
          <p className="sc-say" dir="auto">
            {i.about.slice(0, 200)}
          </p>
        )
      )}
      <Facts>
        <Fact name={t`Collection`} whole={i.collection}>
          {(!strange && i.from?.slice(0, 60)) || short(i.collection)}
        </Fact>
        <Fact name={t`Number`}>{i.number}</Fact>
      </Facts>
      <div className="sc-foot">
        <Wrong>{!online && !away && !strange && offline()}</Wrong>
        {away ? (
          <Button onClick={() => void unhide()}>{t`Show it again`}</Button>
        ) : strange ? (
          <div className="sc-two">
            <Button quiet onClick={() => void sort(true)}>{t`Keep it`}</Button>
            <Button onClick={() => void sort(false)}>{t`Hide it`}</Button>
          </div>
        ) : going ? (
          <>
            <p className="sc-say text-center">{t`On its way to ${called(paidTo(going.what))}`}</p>
            <Button onClick={() => follow(going.id)}>{t`See it`}</Button>
          </>
        ) : allowed.isError && online ? (
          <>
            <Wrong>{t`Couldn’t check if you can send this.`}</Wrong>
            <Button busy={allowed.isFetching} onClick={() => void allowed.refetch()}>
              {t`Try again`}
            </Button>
          </>
        ) : gives === false ? (
          <>
            <p className="sc-say text-center">
              <Trans>Sending is off for this collection.</Trans>
            </p>
            <Button disabled={!online} onClick={() => open(`${itemPath(i)}/allow`)}>
              {t`Turn on sending`}
            </Button>
            <TextButton onClick={() => void sort(false)}>{t`Hide it`}</TextButton>
          </>
        ) : (
          <div className="sc-two">
            <Button quiet onClick={() => void sort(false)}>{t`Hide it`}</Button>
            <Button disabled={!online || !gives} onClick={send}>
              <ArrowUp size={20} /> {t`Send`}
            </Button>
          </div>
        )}
      </div>
    </Scene>
  )
}

/** It takes the number's place on the field, with the light behind it. */
const Picture = ({ of }: { of: Parameters<typeof Thumb>[0]['item'] }) => (
  <span className="sc-picture">
    <Thumb item={of} big />
  </span>
)

/** Whether the collection already lets this wallet send. One the guard holds itself needs no permission. */
function useAllowed(i?: Collectible) {
  const { wallet } = useAroundWallet()
  const { network, owner } = useSaved()
  return useQuery({
    queryKey: [network, owner, 'gives', i?.collection, i?.held],
    queryFn: async () =>
      i?.held === 'guard' ||
      (await wallet.health({ kind: 'collection', collection: i?.collection ?? '' })).gives === true,
    enabled: !!i,
    refetchInterval: false,
    meta: { passing: true },
  })
}

export function AllowPage({ collection, number }: { collection: string; number: string }) {
  const { wallet } = useAroundWallet()
  const { online } = useAround()
  const { data, isError, stranger } = useSorted()
  const { change } = useWallet()
  const { busy, problem, ask } = usePasskey()
  const here = useWhileHere()
  const stands = useStands()
  const back = useBack(itemPath({ collection, number }))
  const i = data?.items.find((x) => x.collection === collection && x.number === number)
  // It's a change to the wallet itself, and those are all followed in one place.
  if (change) return <Redirect to="/protection" replace />
  if (!data && !isError && online)
    return (
      <Own step="opening" onBack={back}>
        <Waiting label={t`Loading your collectibles`} of={[132, 96]} />
      </Own>
    )
  // Only for one that's theirs and that they chose to keep. A link can name any contract there is.
  if (!i || stranger(i)) return <Redirect to={itemPath({ collection, number })} replace />
  return (
    <Scene state={stands} onBack={back} held={<Picture of={i} />} chip={<></>}>
      <Title className="sc-title">{t`Turn on sending?`}</Title>
      <p className="sc-say">
        <Trans>This collection needs your yes before you can send. It lasts half a year.</Trans>
      </p>
      <div className="sc-foot">
        <Wrong>{online ? problem : offline()}</Wrong>
        <Button
          busy={!!busy}
          disabled={!online}
          onClick={() => ask('change', () => wallet.change({ kind: 'collection', collection }, here()))}
        >
          {t`Turn on`} {!busy && <FaceId size={20} />}
        </Button>
      </div>
    </Scene>
  )
}

/** The public log only goes back so far, so an old one is found by its collection's address. */
export function FindItemPage() {
  const { server } = useAroundWallet()
  const { network, owner, guard } = useSaved()
  const { online } = useAround()
  const client = useQueryClient()
  const back = useBack('/', { seeing: 'items' })
  const [typed, setTyped] = useState({ collection: '', number: '' })
  const [is, setIs] = useState<'busy' | 'none' | 'silent'>()
  const collection = typed.collection.trim().toUpperCase()
  const wrong = collection.length >= 56 && !isContract(collection)
  const here = useWhileHere()
  /** Which question an answer belongs to. One that was changed since, or left, isn't theirs anymore. */
  const turn = useRef(0)
  const find = async () => {
    const [page, mine] = [here(), ++turn.current]
    const old = () => page.aborted || mine !== turn.current
    setIs('busy')
    try {
      const number = typed.number.trim()
      const n = await server.findCollectible(
        network,
        { owner, guard },
        { collection, ...(number && { number }) },
      )
      if (old()) return
      if (!n) return setIs('none')
      await client.invalidateQueries({ queryKey: [network, owner, 'items'] })
      if (!old()) back()
    } catch {
      if (!old()) setIs('silent')
    }
  }
  const type = (name: 'collection' | 'number') => (text: string) => {
    turn.current++
    setIs(undefined)
    setTyped({ ...typed, [name]: text })
  }
  const plain = { spellCheck: false, autoComplete: 'off', autoCapitalize: 'none' }
  return (
    <Own step="find" onBack={back}>
      <form
        className="contents"
        onSubmit={(e) => {
          e.preventDefault()
          void find()
        }}
      >
        <Title className="sc-title">{t`Add a collectible`}</Title>
        <div className="wl-field">
          <span className="wl-grow">
            <span aria-hidden="true">{typed.collection || t`Collection’s address`}</span>
            <textarea
              rows={1}
              value={typed.collection}
              aria-label={t`Collection’s address`}
              placeholder={t`Collection’s address`}
              onChange={(e) => type('collection')(e.target.value.replace(/\s/g, ''))}
              {...plain}
            />
          </span>
        </div>
        <label className="wl-field">
          <Tag on={!!typed.number}>{t`Number`}</Tag>
          <input
            className="w-full outline-none placeholder:text-soft"
            placeholder={t`Its number, if you know it`}
            value={typed.number}
            onChange={(e) => type('number')(e.target.value)}
            {...plain}
          />
        </label>
        <div className="sc-under">
          <Wrong>
            {!online
              ? offline()
              : wrong
                ? t`That isn’t a collection’s address. It starts with C.`
                : is === 'none'
                  ? typed.number.trim()
                    ? t`Couldn’t find one of yours there.`
                    : t`Couldn’t find one of yours there. Try adding its number.`
                  : is === 'silent' && t`Couldn’t look right now. Try again.`}
          </Wrong>
        </div>
        <div className="sc-foot">
          <Button type="submit" busy={is === 'busy'} disabled={!online || !isContract(collection)}>
            {t`Find it`}
          </Button>
        </div>
      </form>
    </Own>
  )
}
