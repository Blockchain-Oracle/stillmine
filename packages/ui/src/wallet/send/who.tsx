/**
 * Who it's for. The people they know are here by their faces, one press away. Anyone else is an address, a name, a link
 * or a code in one field, and gets a face the moment the address is whole.
 */
import { t } from '@lingui/core/macro'
import { isNobody, likeOther, readOther } from '@stillmine/core/across/address'
import { isContract } from '@stillmine/core/address'
import { OTHERS, type OtherId, USDC } from '@stillmine/core/config'
import { PLACES } from '@stillmine/core/config/others'
import type { Person } from '@stillmine/core/people'
import { NoSuchName } from '@stillmine/core/people/names'
import { meant } from '@stillmine/core/people/typed'
import { goesByLink, type SendProblem } from '@stillmine/core/send/check'
import { siteCode } from '@stillmine/core/sites/code'
import { sendProblem, short } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { Scan as ScanIcon } from '../../icons/bold.tsx'
import { Close } from '../../icons/bold-more.tsx'
import { ChevronRight } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { PlaceMark } from '../across/marks.tsx'
import { type Paid, Places, paidThere, someOf } from '../across/places.tsx'
import { whoQuery } from '../across/says.ts'
import { useAroundWallet, useCalled, useCamera, useHome, useSaved } from '../bindings.tsx'
import { useDraft, withMemo, writeDraft, writeLink, writeWho } from '../draft.ts'
import { Face } from '../face.tsx'
import { useBack, useFor, useReadTo, useWide } from '../frame.tsx'
import { itemPath } from '../items.tsx'
import { openAsk } from '../link.ts'
import {
  ABOUT_WHO,
  aboutWho,
  nobody,
  noItems,
  publicly,
  useReceiver,
  useStar,
  useStranger,
} from '../pay/payee.ts'
import { Compared, copied, offline, TextButton, Thumb, Wrong } from '../pieces.tsx'
import { when } from '../rows.tsx'
import { Sheet } from '../sheet.tsx'
import { writeSwap } from '../swap/draft.ts'
import { Bar } from './bar.tsx'
import { Ends } from './ends.tsx'
import { Portrait } from './portrait.tsx'
import { useView } from './view.ts'

const Camera = lazy(() => import('../scan.tsx'))

/** The lists can be wrong, so the last word is theirs. */
const THEIR_CALL: readonly SendProblem[] = ['only-sends', 'retired', 'fraud']

export function WhoPage() {
  const { wallet } = useAroundWallet()
  const camera = useCamera()
  const { id, owner, network } = useSaved()
  const { online } = useAround()
  const called = useCalled()
  const draft = useDraft(id)
  // One on another network is nobody on Stellar, so nothing here is asked about it.
  const d = draft.there ? { ...draft, to: '' } : draft
  const [, go] = useLocation()
  const page = useReadTo()
  const back = useBack(d.item ? itemPath(d.item) : '/')
  const [left, setLeft] = useState(false)
  const { view, open, close } = useView<'scan'>('/send')
  /** Home has a button of its own for it. */
  const [scans, setScans] = useState(useFor('scan'))
  /** It all came from a link or an earlier payment. */
  const [set] = useState(() => window.history.state === 'on')
  // With a keyboard at hand they can type at once. On a phone it would open over the people they know.
  const wide = useWide()
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (wide) field.current?.focus({ preventScroll: true })
  }, [wide])
  /** They picked someone they know, or read a link, so there's nothing more to ask here. */
  const [picked, setPicked] = useState(set)

  const typed = meant(d.typed)
  const star = useStar(typed.is === 'star' ? typed.name : undefined)
  const receiver = useReceiver(d.to)
  const r = receiver.data
  const { data: home } = useHome()
  const other = typed.is === 'other' ? readOther(typed.text) : undefined
  const far = other && 'to' in other ? other.to : undefined
  /** Their code can name the network, or the address does, and then it isn't asked. */
  const chain = typed.is === 'other' ? typed.chain : undefined
  const named =
    other && 'on' in other ? other.on : chain && PLACES[network].find((p) => p.chain === chain)?.id
  const { data: whose } = useQuery({
    ...whoQuery(network, 'solana', far ?? ''),
    enabled: !!far && named === 'solana' && online,
  })
  const paidFar = paidThere(home?.history?.rows ?? [])

  // The site decides who that name is, and which memo they need.
  const found = star.data
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the site has answered
  useEffect(() => {
    if (!found || typed.is !== 'star' || found.address === d.to) return
    const { memo } = found
    writeWho(id, found.address, { star: typed.name, ...(memo && { ...withMemo(memo), fixed: true }) })
  }, [found])

  const type = (text: string) => {
    // Whoever has one of these came to connect a site. There's one button on Home for every code.
    if (siteCode(text)) return go('/sites/connect', { replace: true, state: { code: text } })
    setPicked(false)
    setLeft(false)
    const is = meant(text)
    if (is.is === 'address') return writeWho(id, is.to)
    // Anything more than an address gets its own page, where it can be read before it's used.
    if (is.is === 'link') openAsk(is.link)
    writeWho(id, '', { typed: is.is === 'link' ? '' : text })
  }
  const clear = () => {
    type('')
    requestAnimationFrame(() => field.current?.focus())
  }

  const { recent, saved, moved, known } = useStranger(d)
  const problem = typed.is === 'part' && (typed.wrong || left) ? 'bad-address' : aboutWho(d, owner, r)
  const stop = problem && ABOUT_WHO.includes(problem) ? problem : undefined
  const theirs = publicly(r)
  const noItem = !!d.item && noItems(r)
  const says = stop && sendProblem(stop, '')
  const ready = !!d.to && !!r && !stop && !noItem
  const unknown = star.error instanceof NoSuchName
  /** The question waits for a connection, and goes out by itself when that's back. */
  const cut = !online && ((!!d.to && !r) || (typed.is === 'star' && !found))

  const next = () => {
    if (!ready || known) return
    const asks = !d.item && (problem === 'needs-memo' || problem === 'ask-memo')
    const over = { over: true }
    const [to, state] = d.item
      ? ['/send/check', over]
      : asks
        ? ['/send/amount', { view: 'memo' }]
        : set && d.amount
          ? ['/send/check', undefined]
          : ['/send/amount', undefined]
    // Going back to a page that only passes them on would send them forward again.
    go(to, { ...(set && { replace: true }), state })
  }
  // Someone they know goes straight on, once we've looked again that nothing changed.
  const straight = picked && ready && !known && !receiver.isFetching
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when it's ready
  useEffect(() => {
    if (!straight) return
    setPicked(false)
    next()
  }, [straight])

  /** Dollars go to another network from one place: the card that bridges, with the address on it already. */
  const bridge = (to: string, there: OtherId) => {
    const same = d.coin === USDC[network]
    writeSwap(id, { giveAt: undefined, intoAt: there, to, of: undefined, amount: same ? d.amount : '' })
    writeDraft(id)
    go('/swap', { state: 'bridge' })
  }

  /** A whole address that nobody can have is a mistake, so it gets no face. */
  const somebody = !!d.to && stop !== 'bad-address'
  const title = d.item ? t`Who gets it?` : t`Who’s it for?`
  const farAlike =
    far && !d.said.other
      ? likeOther(
          far,
          paidFar.map((p) => p.to),
        )
      : undefined
  const alike = known
    ? {
        ...{ known, other: d.to, star: moved?.star, name: moved?.name ?? called(known) },
        onKnown: () => writeWho(id, known, withMemo(moved?.memo)),
        onOther: async () => {
          if (moved) {
            await wallet.savePerson({ ...moved, address: d.to, memo: found?.memo, at: Date.now() })
            await wallet.forgetPerson(moved)
          }
          writeDraft(id, { said: { ...d.said, other: true } })
        },
        onBack: () => writeWho(id, ''),
      }
    : far && farAlike
      ? {
          ...{ known: farAlike, other: far, star: undefined, name: short(farAlike) },
          onKnown: () => type(farAlike),
          onOther: () => writeDraft(id, { said: { ...d.said, other: true } }),
          onBack: () => type(''),
        }
      : undefined
  if (alike)
    return (
      <main className="sc sw py" ref={page}>
        <Bar
          title={alike.star ? t`Their address changed` : t`It only looks familiar`}
          onBack={alike.onBack}
        />
        <Alike key={alike.other} {...alike} />
      </main>
    )

  const noOther =
    other && 'part' in other && (other.wrong || left)
      ? t`This address has a mistake in it.`
      : far && d.item
        ? t`Collectibles can’t leave Stellar.`
        : far && (isNobody(network, far) || whose?.is === 'not-one')
          ? t`This is nobody’s address. Money sent there is lost.`
          : whose?.is === 'shut'
            ? t`This address can’t take ${'USDC'}.`
            : !!chain && !named && t`This code is for a network we can’t send to.`

  const pick = (p: Person) => {
    if (p.star) return type(p.star)
    writeWho(id, p.address, withMemo(p.memo))
    setPicked(true)
  }
  const search = typed.is === 'search' ? typed.text : ''
  const fits = (address: string) => !search || called(address).toLowerCase().includes(search)
  const everyone: One[] = [
    ...recent
      .filter((x) => fits(x.address))
      .map((x) => {
        const friend = saved.find((p) => p.address === x.address)
        return {
          ...{ key: x.address, of: x.address, name: friend?.name, note: when(x.at) },
          onPress: () => {
            if (friend) return pick(friend)
            // The memo they used last time, there to be checked.
            writeWho(id, x.address, withMemo(x.memo))
            setPicked(true)
          },
        }
      }),
    ...saved
      .filter(
        (p) =>
          !recent.some((x) => x.address === p.address) &&
          (fits(p.address) || p.star?.toLowerCase().includes(search)),
      )
      .map((p) => ({
        ...{ key: p.address, of: p.address, name: p.name, note: p.star ?? short(p.address) },
        onPress: () => pick(p),
      })),
    ...(search || d.item ? [] : someOf(paidFar)).map((p: Paid) => ({
      ...{ key: `${p.there} ${p.to}`, of: p.to, there: p.there },
      note: t`${OTHERS[p.there].name}. ${when(p.at)}`,
      onPress: () => bridge(p.to, p.there),
    })),
  ]
  const none = !!search && !everyone.length
  const byLink = () => {
    writeLink(id, (coin) => goesByLink(network, coin))
    go('/send/amount')
  }

  const wrong =
    says?.text ??
    (noOther ||
      (noItem
        ? theirs?.name
          ? t`${theirs.name} can’t take collectibles.`
          : t`This exchange can’t take collectibles.`
        : star.error
          ? unknown
            ? nobody()
            : t`${d.typed.split('*')[1] ?? ''} didn’t answer.`
          : none
            ? nobody()
            : receiver.isError
              ? online
                ? t`Couldn’t check this address.`
                : offline()
              : undefined))
  const about = d.to && r && !wrong && (
    <About
      {...{ r, to: d.to, item: !!d.item }}
      name={theirs?.name}
      memo={r.memo || theirs?.memo === 'must'}
    />
  )
  const [name, under] = d.to
    ? [
        d.star ?? theirs?.name ?? (called(d.to) === short(d.to) ? undefined : called(d.to)),
        <Ends key={d.to} of={d.to} />,
      ]
    : []

  return (
    <main className="sc sw py" ref={page}>
      <Bar title={title} onBack={back} />
      <form
        className="sw-main py-main"
        onSubmit={(e) => {
          e.preventDefault()
          next()
        }}
      >
        {d.item && (
          <p className="py-item">
            <Thumb item={d.item} />
          </p>
        )}
        <div className="wh-field" data-wrong={(!!wrong && !none) || undefined}>
          <input
            ref={field}
            value={d.typed}
            onChange={(e) => type(e.target.value)}
            onFocus={() => setLeft(false)}
            onBlur={() => setLeft(true)}
            placeholder={t`Address or name`}
            aria-label={t`Address or name`}
            aria-invalid={!!wrong}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="next"
          />
          {d.typed ? (
            <button type="button" className="sh-round" aria-label={t`Clear`} onClick={clear}>
              <Close size={16} />
            </button>
          ) : (
            <>
              {'clipboard' in navigator && 'readText' in navigator.clipboard && (
                <button
                  type="button"
                  className="sw-pill"
                  onClick={async (e) => {
                    const text = await copied(e.currentTarget)
                    if (text) type(text)
                    else field.current?.focus()
                  }}
                >
                  {t`Paste`}
                </button>
              )}
              {camera && (
                <button
                  type="button"
                  className="sh-round"
                  aria-label={t`Scan a code`}
                  onClick={() => open('scan')}
                >
                  <ScanIcon size={20} />
                </button>
              )}
            </>
          )}
        </div>

        {somebody ? (
          <section className="py-one" key={d.to}>
            <Portrait of={d.to} name={name} size={128} />
            {name && <h2>{name}</h2>}
            {under}
            <div className="py-says" role="status">
              {wrong ? <Wrong>{wrong}</Wrong> : (about ?? (!r && <span className="ghost" />))}
            </div>
          </section>
        ) : (
          <div className="py-says" role="status" data-quiet={(!wrong && !star.isFetching) || undefined}>
            {wrong ? <Wrong>{wrong}</Wrong> : star.isFetching && <p>{t`Looking up the name`}</p>}
          </div>
        )}
        {far && !noOther && (
          <Places
            {...{ to: far, paid: paidFar, now: draft.there }}
            only={named || undefined}
            who={whose}
            onPick={(there) => bridge(far, there)}
          />
        )}
        {!d.to && typed.is !== 'part' && typed.is !== 'star' && !other && (
          <>
            {!!everyone.length &&
              (search ? <Rows of={everyone} /> : <Faces name={t`People you’ve paid`} of={everyone} />)}
            {!d.typed && !d.item && (
              <button type="button" className="py-link" onClick={byLink}>
                <Portrait size={52} by={owner} />
                <span>
                  <b>{t`Send with a link`}</b>
                  <small>{t`For someone without a wallet`}</small>
                </span>
                <ChevronRight size={22} />
              </button>
            )}
          </>
        )}
        {/* With nothing typed there's nothing to go on with: they pick someone, or fill the field. */}
        {(d.to || star.error) && (
          <div className="py-go">
            {receiver.isError || (star.error && !unknown) ? (
              <Button
                busy={receiver.isFetching || star.isFetching}
                disabled={!online}
                onClick={() => (star.error ? star : receiver).refetch()}
              >
                {t`Try again`}
              </Button>
            ) : stop || unknown || noItem ? (
              <Button onClick={clear}>{t`Use another address`}</Button>
            ) : (
              <Button type="submit" busy={(!cut && !r) || picked} disabled={!ready}>
                {cut ? t`You’re offline` : t`Continue`}
              </Button>
            )}
            {stop && THEIR_CALL.includes(stop) && (
              <TextButton onClick={() => writeDraft(id, { said: { ...d.said, sure: true } })}>
                {t`Send there anyway`}
              </TextButton>
            )}
          </div>
        )}
      </form>
      <Sheet
        of={
          view === 'scan' || scans
            ? {
                ...{ name: t`Scan a code`, view: 'scan' },
                children: (
                  <div className="ck">
                    <Suspense fallback={<div className="ck-waits" />}>
                      <Camera
                        named
                        onClose={() => [setScans(false), close()]}
                        onFound={(text) => {
                          setScans(false)
                          close()
                          type(text)
                        }}
                      />
                    </Suspense>
                  </div>
                ),
              }
            : undefined
        }
        onClose={() => [setScans(false), close()]}
      />
    </main>
  )
}

/** What's worth knowing before going on. Nothing, for an ordinary address. */
function About({
  r,
  name,
  to,
  item,
  memo,
}: {
  r: { opened: boolean }
  name?: string | undefined
  to: string
  item: boolean
  memo: boolean
}) {
  const says = name
    ? memo && t`An exchange. It needs a memo.`
    : isContract(to)
      ? item
        ? t`This is an app, not a person. It may not be able to give it back.`
        : t`This is an app, not a person. Only pay it if it asked you to.`
      : !r.opened && t`Nobody has used this address yet, so check it’s right.`
  return says ? <p>{says}</p> : null
}

interface One {
  key: string
  of: string
  name?: string | undefined
  note: string
  /** The other network their address is on. */
  there?: OtherId
  onPress: () => void
}
const Picture = ({ of: x, size }: { of: One; size: number }) => (
  <span className="py-face">
    <Face of={x.of} name={x.name} size={size} />
    {x.there && <PlaceMark id={x.there} />}
  </span>
)
/** People are found by their faces. The one they paid last is first. */
const Faces = ({ name, of }: { name: string; of: One[] }) => (
  <section aria-label={name}>
    <ul className="py-faces">
      {of.map((x) => (
        <li key={x.key}>
          <button type="button" onClick={x.onPress}>
            <Picture of={x} size={64} />
            <b>{x.name ?? <bdi>{`${x.of.slice(0, 4)}…${x.of.slice(-4)}`}</bdi>}</b>
            <span className="sr-only">{x.note}</span>
          </button>
        </li>
      ))}
    </ul>
  </section>
)
const Rows = ({ of }: { of: One[] }) => (
  <ul className="py-rows">
    {of.map((x) => (
      <li key={x.key}>
        <button type="button" className="sc-row" onClick={x.onPress}>
          <Picture of={x} size={46} />
          <span className="sc-what">
            <b>{x.name ?? short(x.of)}</b>
            <small>{x.note}</small>
          </span>
        </button>
      </li>
    ))}
  </ul>
)

/**
 * It reads like someone they know, and isn't: thieves make addresses with the same two ends. Their pictures stand side
 * by side, and the letters that differ stand out under them.
 */
function Alike(p: {
  known: string
  name: string
  other: string
  /** The name they were saved under, if it's the name that moved. */
  star?: string | undefined
  onKnown: () => void
  onOther: () => void
}) {
  // Its short form is the other one's too, so it can't tell them apart.
  const plain = p.name === short(p.known)
  const known = plain ? t`The one you know` : p.name
  return (
    <div className="sw-main py-main">
      <ul className="py-two">
        <li>
          <Portrait of={p.known} name={plain ? undefined : p.name} size={104} />
          <b>{known}</b>
        </li>
        <li data-wrong>
          <Portrait of={p.other} size={104} />
          <b>{t`The new one`}</b>
        </li>
      </ul>
      <p className="py-lead">{p.star ? t`Ask ${p.name} before you pay.` : t`Thieves copy both ends.`}</p>
      <Compared known={p.known} knownAs={known} other={p.other} />
      <div className="py-go">
        <Button onClick={p.onKnown}>{p.star ? t`Use the old one` : t`Use the one I know`}</Button>
        <TextButton onClick={p.onOther}>
          {p.star ? t`They told me it changed` : t`Pay the new one`}
        </TextButton>
      </div>
    </div>
  )
}
