/**
 * One collectible, in a room of its own: the picture large, on a colour that's read off it, and beside it what it is, who
 * made it and who gave it. One nobody asked for hangs in a grey room, and keeping it is what lights that.
 */
import { t } from '@lingui/core/macro'
import { isRunning, paidTo } from '@stillmine/core/flow'
import { day } from '@stillmine/core/say'
import { short } from '@stillmine/core/words'
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { Caret, Up } from '../icons/bold.tsx'
import { ArrowLeft, LinkExternal } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { useAroundWallet, useCalled, useNames, useSaved, useWallet } from './bindings.tsx'
import { tinted, useRoom } from './coin-tint.ts'
import { writeWho } from './draft.ts'
import { Face } from './face.tsx'
import { Title, useBack, useFollow, useOpen, useReadTo } from './frame.tsx'
import { useAdd, useAllowed } from './item-asks.ts'
import { Picture } from './item-picture.tsx'
import { itemPath, markOf, useSorted } from './items.ts'
import { MadeBy } from './made-by.tsx'
import { itemName, offline, unasked, Wrong } from './pieces.tsx'
import { travels, travelsBack } from './travel.ts'
import './swap/swap.css'
import './coin.css'
import './item.css'

/** Its colour opens from behind it the first time. Coming back to it isn't news. */
const opened = new Set<string>()

export function ItemPage({ collection, number }: { collection: string; number: string }) {
  const { wallet } = useAroundWallet()
  const { network, id } = useSaved()
  const { online } = useAround()
  const { data, hidden, stranger, isError, isFetching, refetch } = useSorted()
  const { actions } = useWallet()
  const called = useCalled()
  const named = useNames()
  const follow = useFollow()
  const add = useAdd()
  const [, go] = useLocation()
  const open = useOpen()
  /** To the tab they came from. */
  const was = useBack('/', { seeing: 'items' })
  const back = () => travelsBack(was)
  const [behind, setBehind] = useState(false)
  const [closer, setCloser] = useState(false)
  const i = data?.items.find((x) => x.collection === collection && x.number === number)
  const strange = !!i && stranger(i)
  const allowed = useAllowed(strange ? undefined : i)
  const colour = useRoom(strange ? undefined : i)
  if (!i) {
    if (data?.looking || (!data && !isError && online))
      return (
        <Room onBack={back} picture={<span className="pc ghost" />}>
          <div className="rm-waits" role="status" aria-label={t`Loading your collectibles`}>
            <span className="ghost" />
            <span className="ghost" />
          </div>
        </Room>
      )
    // A list that couldn't be read again proves nothing about what's not on it.
    const gone = data && !isError && online
    return (
      <Room onBack={back} picture={<span className="pc wa-empty" />}>
        <Title className="rm-name">{gone ? t`It’s not in this wallet` : t`Couldn’t load it`}</Title>
        <p className="rm-says">
          {gone ? t`If it was sent, Activity shows where.` : t`It’s still yours. This is only the list.`}
        </p>
        <footer className="sc-foot">
          <Wrong>{!online && offline()}</Wrong>
          {gone ? (
            <Button onClick={() => go('/activity')}>{t`See Activity`}</Button>
          ) : (
            <Button busy={isFetching && online} disabled={!online} onClick={() => void refetch()}>
              {t`Try again`}
            </Button>
          )}
        </footer>
      </Room>
    )
  }
  const mark = markOf(network, i)
  const away = hidden.includes(i)
  // Its own payment is still being carried out, so it's not to give again.
  const going = actions.find(
    (a) =>
      isRunning(a) &&
      a.what.kind === 'give' &&
      a.what.item.collection === collection &&
      a.what.item.id === i.id,
  )
  const keep = () => {
    // Our server lists what they chose first, however many strangers send. This device remembers it either way.
    void add({ collection, number }).catch(() => 0)
    void wallet.prefer((p) => ({
      keptItems: [...new Set([...p.keptItems, mark])],
      hiddenItems: p.hiddenItems.filter((x) => x !== mark),
    }))
  }
  const hides = (is: boolean) =>
    wallet.prefer((p) => ({
      hiddenItems: is ? [...new Set([...p.hiddenItems, mark])] : p.hiddenItems.filter((x) => x !== mark),
    }))
  const send = () => {
    if (allowed.data === false) return open(`${itemPath(i)}/allow`)
    writeWho(id, '', { item: i, amount: '' })
    open('/send')
  }
  const name = strange ? t`Unknown collectible` : itemName(i)
  const from = !strange && i.from?.slice(0, 60)
  const site = i.site && new URL(i.site).host.replace(/^www\./, '')
  const picture = <Picture of={i} travels={!closer} />
  return (
    <Room
      onBack={back}
      of={mark}
      colour={colour}
      picture={
        i.picture ? (
          <button type="button" aria-label={t`Look closer`} onClick={() => travels(() => setCloser(true))}>
            {picture}
          </button>
        ) : (
          picture
        )
      }
      over={
        closer && (
          <Closer name={name} onClose={() => travels(() => setCloser(false))}>
            <Picture of={i} travels />
          </Closer>
        )
      }
    >
      <Title className="rm-name">{name}</Title>
      <ul className="rm-by">
        <MadeBy
          name={t`Collection`}
          by={from || short(collection)}
          of={collection}
          open={behind}
          onOpen={setBehind}
        >
          <p>{t`This is number ${number} in it. Names can be copied, so check the address.`}</p>
        </MadeBy>
      </ul>
      {strange ? (
        <Wrong>{unasked()}</Wrong>
      ) : (
        i.about && (
          <p className="rm-says" dir="auto">
            {i.about}
          </p>
        )
      )}
      {!strange && i.traits && (
        <ul className="rm-traits" aria-label={t`Traits`}>
          {i.traits.map((x) => (
            <li key={`${x.name} ${x.is}`} dir="auto">
              {x.name && <small>{x.name}</small>}
              <b>{x.is}</b>
            </li>
          ))}
        </ul>
      )}
      <ul className="cn-about">
        {i.who ? (
          <li>
            <button type="button" className="rm-who" onClick={() => open(`/people/${i.who}`)}>
              <Face of={i.who} name={named(i.who)} size={42} />
              <span>
                <b>{t`From ${called(i.who)}`}</b>
                {i.at && <small>{day(i.at, 'long')}</small>}
              </span>
              <Caret size={16} />
            </button>
          </li>
        ) : (
          i.at && (
            <li className="cn-line">
              <span>{t`Yours since`}</span>
              <b>{day(i.at, 'long')}</b>
            </li>
          )
        )}
        {!strange && site && (
          <li>
            <a className="cn-line" href={i.site} target="_blank" rel="noreferrer">
              <span>{t`Its website`}</span>
              <b dir="ltr">{site}</b>
              <LinkExternal size={16} />
            </a>
          </li>
        )}
        {!strange && (
          <li>
            <button
              type="button"
              role="switch"
              aria-checked={!away}
              className="cn-line"
              onClick={() => void hides(!away)}
            >
              <span>{t`Show on Home`}</span>
              <i className="sc-toggle" />
            </button>
          </li>
        )}
      </ul>
      <footer className="sc-foot">
        <Wrong>{!online && !strange && offline()}</Wrong>
        {strange ? (
          <div className={away ? undefined : 'sc-two'}>
            {!away && <Button quiet onClick={() => void hides(true).then(back)}>{t`Hide it`}</Button>}
            <Button onClick={keep}>{t`Keep it`}</Button>
          </div>
        ) : going ? (
          <Button quiet onClick={() => follow(going.id)}>
            {t`On its way to ${called(paidTo(going.what))}`} <Caret size={16} className="rm-on" />
          </Button>
        ) : allowed.isError && online ? (
          <>
            <Wrong>{t`Couldn’t check if you can send this.`}</Wrong>
            <Button busy={allowed.isFetching} onClick={() => void allowed.refetch()}>
              {t`Try again`}
            </Button>
          </>
        ) : (
          <Button disabled={!online || allowed.data === undefined} onClick={send}>
            <Up size={20} /> {t`Send`}
          </Button>
        )}
      </footer>
    </Room>
  )
}
/** Never pages here: they open over the page they're about. */
export const AllowPage = (_: { collection: string; number: string }) => null
export const FindItemPage = () => null

/** The picture on its colour, and beside it, or under it on a phone, what there is to say. */
function Room({
  of = '',
  colour,
  picture,
  over,
  onBack,
  children,
}: {
  /** Which one. */
  of?: string
  /** Without one it's grey. */
  colour?: string | undefined
  picture: ReactNode
  over?: ReactNode
  onBack: () => void
  children: ReactNode
}) {
  const { network } = useSaved()
  const page = useReadTo()
  const lit = !!colour
  const [already] = useState(() => opened.has(of))
  useEffect(() => {
    if (lit) opened.add(of)
  }, [lit, of])
  return (
    <main
      ref={page}
      className="sc sw cn rm"
      data-lit={lit ? 'on' : 'off'}
      data-already={already || undefined}
      style={colour ? tinted(colour) : undefined}
    >
      <div className="sc-field">
        <span className="sc-light" aria-hidden="true" />
        <header className="sc-top sw-top">
          <button type="button" onClick={onBack} aria-label={t`Back`} className="sc-back">
            <ArrowLeft size={24} />
          </button>
          {network === 'testnet' && <span className="rm-net">{t`Testnet`}</span>}
        </header>
        <div className="rm-wall pc-in">{picture}</div>
      </div>
      <div className="rm-body">{children}</div>
      {over}
    </main>
  )
}

/** Nothing but the picture, as large as the screen. */
function Closer({ name, onClose, children }: { name: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const d = box.current
    d?.showModal()
    // Closing it, and not only taking it away, gives the keyboard its place back.
    return () => d?.close()
  }, [])
  return (
    <dialog
      ref={box}
      className="rm-closer"
      aria-label={name}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      <button type="button" className="pc-in" aria-label={t`Close`} onClick={onClose}>
        {children}
      </button>
    </dialog>
  )
}
