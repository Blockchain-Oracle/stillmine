/** Collectibles: the ones this wallet holds, one of them up close, and the permission to send from a collection. */
import { isContract } from '@stillmine/core/address'
import type { Item } from '@stillmine/core/flow'
import { inNetwork } from '@stillmine/core/prefs'
import type { Collectible } from '@stillmine/core/read/collectibles'
import { short } from '@stillmine/core/words'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, Redirect, useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { ArrowUp, ChevronRight, FaceId, Plus } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { useAroundWallet, useSaved, useWallet } from './bindings.tsx'
import { writeWho } from './draft.ts'
import { Page } from './frame.tsx'
import { usePasskey } from './outside.tsx'
import { Fact, Facts, itemName, Net, OFFLINE, Tag, TextButton, Thumb, UNASKED, Wrong } from './pieces.tsx'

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
  const [open, setOpen] = useState(false)
  if (!data)
    return isError || !online ? (
      <div className="wl-broken">
        <h2>{online ? 'Couldn’t load your collectibles' : 'You’re offline'}</h2>
        <p>They’re still yours. This is only the list.</p>
        {online && (
          <Button className="mt-4 !h-12 !w-auto" busy={isFetching} onClick={() => void refetch()}>
            Try again
          </Button>
        )}
      </div>
    ) : (
      <ul className="wl-grid" role="status" aria-label="Loading your collectibles">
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
              <Link href={itemPath(i)}>
                <Thumb item={i} />
                <span>{itemName(i)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {!shown.length && !data.looking && (
        <div className="wl-broken">
          <h2>No collectibles yet</h2>
          <p>Ones you get on Stellar show here.</p>
        </div>
      )}
      {data.looking && (
        <p className="wl-say" role="status">
          Still looking through Stellar
        </p>
      )}
      {strange.length > 0 && (
        <>
          <button type="button" className="wl-row" aria-expanded={open} onClick={() => setOpen(!open)}>
            <span className="wl-name">
              {`New · ${strange.length}`}
              <small>Sent by someone you don’t know</small>
            </span>
            <ChevronRight size={20} className={open ? 'rotate-90' : ''} />
          </button>
          {/* No picture and no name until it's opened: either could be an advert, or worse. */}
          {open && (
            <ul>
              {strange.map((i) => (
                <li key={i.collection + i.id}>
                  <Link href={itemPath(i)} className="wl-row">
                    <span className="wl-name">
                      Unknown collectible
                      <small>Collection {short(i.collection)}</small>
                    </span>
                    <ChevronRight size={20} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {hidden.length > 0 && (
        <Link href="/settings/hidden" className="wl-extra">
          {hidden.length} hidden
        </Link>
      )}
      <Link href="/items/find" className="wl-extra">
        <Plus size={16} /> Add one that’s missing
      </Link>
    </>
  )
}

export function ItemPage({ collection, number }: { collection: string; number: string }) {
  const { wallet, server } = useAroundWallet()
  const { network, id, owner, guard } = useSaved()
  const { online } = useAround()
  const { data, shown, hidden, stranger, isError } = useSorted()
  const [, go] = useLocation()
  /** To the tab they came from. */
  const home = () => go('/', { state: 'items' })
  const i = data?.items.find((x) => x.collection === collection && x.number === number)
  const { data: gives } = useAllowed(i)
  if (!data && !isError)
    return (
      <Page title="" back="/" end={<Net />}>
        {' '}
      </Page>
    )
  if (!i)
    return (
      <Page title={isError ? 'Couldn’t load it' : 'It’s not in this wallet'} back="/" end={<Net />}>
        <p className="wl-say">
          {isError ? 'It’s still yours. This is only the list.' : 'If it was sent, Activity shows where.'}
        </p>
        <div className="wl-foot">
          <Button onClick={() => go(isError ? '/' : '/activity')}>
            {isError ? 'Go back' : 'See Activity'}
          </Button>
        </div>
      </Page>
    )
  const mark = markOf(network, i)
  const away = hidden.includes(i)
  const known = shown.includes(i)
  /** The picture is here because they opened it. */
  const strange = stranger(i)
  /** Back where it was. A stranger's is still a stranger's. */
  const unhide = () =>
    wallet.prefer((p) => ({ hiddenItems: p.hiddenItems.filter((x) => x !== mark) })).then(home)
  /** `keep`: it's shown with the others from now on. */
  const sort = (keep: boolean) => {
    // Our server lists what they chose first, however many strangers send. This device remembers it either way.
    if (keep) void server.findCollectible(network, { owner, guard }, { collection, number }).catch(() => 0)
    return wallet
      .prefer((p) => ({
        keptItems: keep ? [...new Set([...p.keptItems, mark])] : p.keptItems.filter((x) => x !== mark),
        hiddenItems: keep ? p.hiddenItems.filter((x) => x !== mark) : [...new Set([...p.hiddenItems, mark])],
      }))
      .then(home)
  }
  const send = () => {
    writeWho(id, '', { item: i, amount: '' })
    go('/send')
  }
  return (
    <Page title={strange ? 'Unknown collectible' : itemName(i)} back={home} end={<Net />}>
      <Thumb item={strange ? { ...i, name: undefined } : i} big />
      {i.about && !strange && <p className="wl-say">{i.about.slice(0, 200)}</p>}
      <Facts>
        <Fact name="Collection" whole={i.collection}>
          {(!strange && i.from?.slice(0, 60)) || short(i.collection)}
        </Fact>
        <Fact name="Number">{i.number}</Fact>
      </Facts>
      <div className="wl-foot">
        {strange && <p className="wl-note !mt-0">{UNASKED}</p>}
        {known && gives === false ? (
          <Button disabled={!online} onClick={() => go(`${itemPath(i)}/allow`)}>
            Turn on sending
          </Button>
        ) : (
          known && (
            <Button disabled={!online || gives === undefined} onClick={send}>
              <ArrowUp size={20} /> Send
            </Button>
          )
        )}
        {away && <Button onClick={() => void unhide()}>Show it again</Button>}
        {strange && !away && <Button onClick={() => void sort(false)}>Hide it</Button>}
        {strange && !away && <TextButton onClick={() => void sort(true)}>Keep it</TextButton>}
        {known && <TextButton onClick={() => void sort(false)}>Hide it</TextButton>}
      </div>
    </Page>
  )
}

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
  const { data } = useItems()
  const { change } = useWallet()
  const { busy, problem, ask } = usePasskey()
  const i = data?.items.find((x) => x.collection === collection && x.number === number)
  // It's a change to the wallet itself, and those are all followed in one place.
  if (change) return <Redirect to="/protection" />
  return (
    <Page title="Turn on sending?" back={itemPath({ collection, number })} end={<Net />}>
      <p className="wl-say">Lasts half a year. Nothing leaves without your passkey.</p>
      <Facts>
        <Fact name="Collection" whole={collection}>
          {i?.from?.slice(0, 60) ?? short(collection)}
        </Fact>
      </Facts>
      <div className="wl-foot">
        <Wrong>{online ? problem : OFFLINE}</Wrong>
        <Button
          busy={!!busy}
          disabled={!online}
          onClick={() => ask('change', () => wallet.change({ kind: 'collection', collection }))}
        >
          Turn on {!busy && <FaceId size={20} />}
        </Button>
      </div>
    </Page>
  )
}

/** The public log only goes back so far, so an old one is found by its collection's address. */
export function FindItemPage() {
  const { server } = useAroundWallet()
  const { network, owner, guard } = useSaved()
  const { online } = useAround()
  const client = useQueryClient()
  const [, go] = useLocation()
  const [typed, setTyped] = useState({ collection: '', number: '' })
  const [is, setIs] = useState<'busy' | 'none' | 'silent'>()
  const collection = typed.collection.trim().toUpperCase()
  const wrong = collection.length >= 56 && !isContract(collection)
  const find = async () => {
    setIs('busy')
    try {
      const number = typed.number.trim()
      const n = await server.findCollectible(
        network,
        { owner, guard },
        { collection, ...(number && { number }) },
      )
      if (!n) return setIs('none')
      await client.invalidateQueries({ queryKey: [network, owner, 'items'] })
      go('/')
    } catch {
      setIs('silent')
    }
  }
  const field = (name: 'collection' | 'number', tag: string, says: string) => (
    <label className="wl-field">
      <Tag on={!!typed[name]}>{tag}</Tag>
      <input
        className="w-full outline-none placeholder:text-soft"
        placeholder={says}
        value={typed[name]}
        onChange={(e) => {
          setIs(undefined)
          setTyped({ ...typed, [name]: e.target.value })
        }}
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="none"
      />
    </label>
  )
  return (
    <Page title="Add a collectible" back="/" end={<Net />}>
      <form
        className="contents"
        onSubmit={(e) => {
          e.preventDefault()
          void find()
        }}
      >
        {field('collection', 'Collection', 'Collection’s address')}
        {field('number', 'Number', 'Its number, if you know it')}
        <div className="wl-under mt-3">
          <Wrong>
            {!online
              ? OFFLINE
              : wrong
                ? 'That isn’t a collection’s address. It starts with C.'
                : is === 'none'
                  ? `Couldn’t find one of yours there.${typed.number.trim() ? '' : ' Try adding its number.'}`
                  : is === 'silent' && 'Couldn’t look right now. Try again.'}
          </Wrong>
        </div>
        <div className="wl-foot">
          <Button type="submit" busy={is === 'busy'} disabled={!online || !isContract(collection)}>
            Find it
          </Button>
        </div>
      </form>
    </Page>
  )
}
