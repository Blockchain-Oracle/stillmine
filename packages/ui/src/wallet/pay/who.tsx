/** Who gets it. One field for an address, a name, a link or a code, and the people they already know. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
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
import { lazy, type ReactNode, Suspense, useEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { ArrowUp, Link, QrCode } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { PlaceMark } from '../across/marks.tsx'
import { Places, paidThere, someOf } from '../across/places.tsx'
import { whoQuery } from '../across/says.ts'
import { useAroundWallet, useCalled, useCamera, useHome, useSaved } from '../bindings.tsx'
import { type Draft, useDraft, withMemo, writeDraft, writeLink, writeWho } from '../draft.ts'
import { Title, useBack, useFor, useWide } from '../frame.tsx'
import { itemPath } from '../items.tsx'
import { openAsk } from '../link.ts'
import { Compared, copied, Letter, offline, TextButton, Wrong } from '../pieces.tsx'
import { when } from '../rows.tsx'
import { ABOUT_WHO, aboutWho, nobody, noItems, publicly, useReceiver, useStar, useStranger } from './payee.ts'
import { Asking } from './top.tsx'

const Scan = lazy(() => import('../scan.tsx'))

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
  const back = useBack(d.item ? itemPath(d.item) : '/')
  const [left, setLeft] = useState(false)
  /** Home has a button of its own for it. */
  const [scanning, setScanning] = useState(useFor('scan'))
  /** It all came from a link or an earlier payment. */
  const [set] = useState(() => window.history.state === 'on')
  // With a keyboard at hand they can type at once. On a phone it would open over the people they know.
  const wide = useWide()
  const field = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (wide) field.current?.focus({ preventScroll: true })
  }, [wide])
  /** They picked someone from the list, or read a link, so there's nothing more to ask here. */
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
    const is = meant(text)
    if (is.is === 'address') return writeWho(id, is.to)
    // Anything more than an address gets its own page, where it can be read before it's used.
    if (is.is === 'link') openAsk(is.link)
    writeWho(id, '', { typed: is.is === 'link' ? '' : text })
  }
  const paste = async (at: HTMLElement) => {
    const text = await copied(at)
    if (text) type(text)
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
    if (!ready) return
    const to = d.item
      ? '/send/check'
      : problem === 'needs-memo' || problem === 'ask-memo'
        ? '/send/memo'
        : set && d.amount
          ? '/send/check'
          : '/send/amount'
    // Going back to a page that only passes them on would send them forward again.
    go(to, set ? { replace: true, state: 'on' } : undefined)
  }
  // Someone from the list goes straight on, once we've looked again that nothing changed.
  const straight = picked && ready && !known && !receiver.isFetching
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when it's ready
  useEffect(() => {
    if (!straight) return
    setPicked(false)
    next()
  }, [straight])

  if (scanning)
    return (
      <Asking step="scan" onBack={() => setScanning(false)}>
        <Suspense>
          <Scan
            onClose={() => setScanning(false)}
            onFound={(text) => {
              setScanning(false)
              type(text)
            }}
          />
        </Suspense>
      </Asking>
    )
  if (known)
    return (
      <Stop
        known={known}
        knownAs={moved?.name ?? called(known)}
        other={d.to}
        star={moved?.star}
        onKnown={() => writeWho(id, known, withMemo(moved?.memo))}
        onOther={async () => {
          if (moved) {
            await wallet.savePerson({ ...moved, address: d.to, memo: found?.memo, at: Date.now() })
            await wallet.forgetPerson(moved)
          }
          writeDraft(id, { said: { ...d.said, other: true } })
        }}
        onBack={() => writeWho(id, '')}
      />
    )

  const alike =
    far && !d.said.other
      ? likeOther(
          far,
          paidFar.map((p) => p.to),
        )
      : undefined
  if (far && alike)
    return (
      <Stop
        known={alike}
        knownAs={short(alike)}
        other={far}
        onKnown={() => type(alike)}
        onOther={() => writeDraft(id, { said: { ...d.said, other: true } })}
        onBack={() => type('')}
      />
    )
  const goThere = (to: string, there: OtherId, said: Draft['said']) => {
    writeWho(id, to, { there, said, coin: USDC[network], ...(d.coin !== USDC[network] && { amount: '' }) })
    go('/send/amount')
  }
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
  const paid = recent.filter((x) => fits(x.address))
  const friends = saved.filter(
    (p) =>
      !paid.some((x) => x.address === p.address) &&
      (fits(p.address) || p.star?.toLowerCase().includes(search)),
  )
  const none = !!search && !paid.length && !friends.length

  return (
    <Asking step="who" set={set} onBack={back}>
      <form
        className="contents"
        onSubmit={(e) => {
          e.preventDefault()
          next()
        }}
      >
        <Title className="sc-title">{d.item ? t`Who gets it?` : t`Who’s it for?`}</Title>
        <div className="wl-field">
          <span className="wl-grow">
            <span aria-hidden="true">{d.typed || t`Address or name`}</span>
            <textarea
              ref={field}
              rows={1}
              value={d.typed}
              aria-label={t`Address or name`}
              placeholder={t`Address or name`}
              aria-invalid={!!says || !!noOther}
              spellCheck={false}
              autoCapitalize="none"
              autoComplete="off"
              autoCorrect="off"
              enterKeyHint="next"
              onChange={(e) => type(e.target.value)}
              onBlur={() => setLeft(true)}
              onFocus={() => setLeft(false)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return
                e.preventDefault()
                next()
              }}
            />
          </span>
          {d.typed ? (
            <button type="button" className="wl-pill" onClick={() => type('')}>
              <Trans>Clear</Trans>
            </button>
          ) : (
            <span className="flex gap-2">
              {'clipboard' in navigator && 'readText' in navigator.clipboard && (
                <button type="button" className="wl-pill" onClick={(e) => paste(e.currentTarget)}>
                  <Trans>Paste</Trans>
                </button>
              )}
              {camera && (
                <button
                  type="button"
                  className="wl-pill !px-2.5"
                  aria-label={t`Scan a code`}
                  onClick={() => setScanning(true)}
                >
                  <QrCode size={18} />
                </button>
              )}
            </span>
          )}
        </div>
        <div className="sc-under" role="status">
          {says ? (
            <Wrong>{says.text}</Wrong>
          ) : noOther ? (
            <Wrong>{noOther}</Wrong>
          ) : noItem ? (
            <Wrong>
              {theirs?.name
                ? t`${theirs.name} can’t take collectibles.`
                : t`This exchange can’t take collectibles.`}
            </Wrong>
          ) : star.error ? (
            <Wrong>{unknown ? nobody() : t`${d.typed.split('*')[1] ?? ''} didn’t answer.`}</Wrong>
          ) : none ? (
            <Wrong>{nobody()}</Wrong>
          ) : star.isFetching ? (
            <p>
              <Trans>Looking up the name</Trans>
            </p>
          ) : receiver.isError ? (
            <Wrong>{online ? t`Couldn’t check this address.` : offline()}</Wrong>
          ) : (
            r && (
              <About
                r={r}
                name={theirs?.name}
                star={d.star}
                to={d.to}
                item={!!d.item}
                memo={r.memo || theirs?.memo === 'must'}
              />
            )
          )}
        </div>
        {far && !noOther && (
          <Places
            {...{ to: far, paid: paidFar, now: draft.there }}
            only={named || undefined}
            who={whose}
            onPick={(there) => goThere(far, there, d.said)}
          />
        )}
        {!d.to && typed.is !== 'part' && !other && (
          <>
            {!d.typed && !d.item && (
              <button
                type="button"
                className="sc-row"
                onClick={() => {
                  writeLink(id, (coin) => goesByLink(network, coin))
                  go('/send/amount')
                }}
              >
                <span className="sc-mark">
                  <Link size={20} />
                </span>
                <span className="sc-what">
                  <b>{t`Send with a link`}</b>
                  <small>{t`For someone without a wallet`}</small>
                </span>
              </button>
            )}
            <List name={t`People you’ve paid`}>
              {paid.map((x) => {
                const friend = saved.find((p) => p.address === x.address)
                return (
                  <Someone
                    key={x.address}
                    name={called(x.address)}
                    note={when(x.at)}
                    mark={called(x.address) === short(x.address) && <ArrowUp size={20} />}
                    onPress={() => {
                      if (friend) return pick(friend)
                      // The memo they used last time, there to be checked.
                      writeWho(id, x.address, withMemo(x.memo))
                      setPicked(true)
                    }}
                  />
                )
              })}
            </List>
            {!search && !d.item && (
              <List name={t`On other networks`}>
                {someOf(paidFar).map((p) => (
                  <Someone
                    key={`${p.there} ${p.to}`}
                    name={short(p.to)}
                    note={t`${OTHERS[p.there].name}. ${when(p.at)}`}
                    logo={<PlaceMark id={p.there} />}
                    onPress={() => goThere(p.to, p.there, {})}
                  />
                ))}
              </List>
            )}
            <List name={t`Saved`}>
              {friends.map((p) => (
                <Someone
                  key={p.address}
                  name={p.name}
                  note={p.star ?? short(p.address)}
                  onPress={() => pick(p)}
                />
              ))}
            </List>
          </>
        )}
        {/* With nothing typed there's nothing to go on with: they pick someone, or fill the field. */}
        {d.typed && !(far && !noOther) && (
          <div className="sc-foot">
            {receiver.isError || (star.error && !unknown) ? (
              <Button
                busy={receiver.isFetching || star.isFetching}
                disabled={!online}
                onClick={() => (star.error ? star : receiver).refetch()}
              >
                {t`Try again`}
              </Button>
            ) : (stop && d.to) || unknown || none || noOther ? (
              <Button onClick={() => type('')}>{t`Use another address`}</Button>
            ) : (
              <Button type="submit" busy={!cut && !!d.to && !r && !stop} disabled={!ready}>
                {cut
                  ? t`You’re offline`
                  : (says?.button ??
                    (d.to || typed.is === 'star' ? t`Continue` : sendProblem('no-address', '').button))}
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
    </Asking>
  )
}

/** What's worth knowing before going on. Nothing, for an ordinary address. */
function About({
  r,
  name,
  star,
  to,
  item,
  memo,
}: {
  r: { opened: boolean }
  name?: string
  star?: string
  to: string
  item: boolean
  memo: boolean
}) {
  if (name)
    return <p className="!text-ink">{memo ? t`This is ${name}. It needs a memo.` : t`This is ${name}.`}</p>
  if (star)
    return (
      <p>
        <Trans>
          {short(to)}, says {star.split('*')[1]}
        </Trans>
      </p>
    )
  if (isContract(to))
    return (
      <p>
        {item
          ? t`This is an app, not a person. It may not be able to give it back.`
          : t`This is an app, not a person. Only pay it if it asked you to.`}
      </p>
    )
  return r.opened ? null : (
    <p>
      <Trans>Nobody has used this address yet, so check it’s right.</Trans>
    </p>
  )
}

const List = ({ name, children }: { name: string; children: ReactNode[] }) =>
  children.length ? (
    <section aria-label={name}>
      <h2 className="sc-head">{name}</h2>
      <ul className="sc-list">{children}</ul>
    </section>
  ) : null

const Someone = ({
  name,
  note,
  mark,
  logo,
  onPress,
}: {
  name: string
  note: string
  mark?: ReactNode
  logo?: ReactNode
  onPress: () => void
}) => (
  <li>
    <button type="button" className="sc-row" onClick={onPress}>
      {logo ?? (mark ? <span className="sc-mark">{mark}</span> : <Letter of={name} />)}
      <span className="sc-what">
        <b>{name}</b>
        <small>{note}</small>
      </span>
    </button>
  </li>
)

/** It reads like someone they know, and isn't. The one page here that has to be answered. */
function Stop(p: {
  known: string
  knownAs: string
  other: string
  /** The name they were saved under, if it's the name that moved. */
  star?: string
  onKnown: () => void
  onOther: () => void
  onBack: () => void
}) {
  return (
    <Asking step="stop" onBack={p.onBack}>
      <Title className="sc-title">
        {p.star ? t`This name leads somewhere new` : t`It only looks familiar`}
      </Title>
      <p className="sc-say">{p.star ? t`Ask ${p.knownAs} before you pay.` : t`Thieves copy both ends.`}</p>
      {/* Its short form is the other one's too, so it can't tell them apart. */}
      <Compared
        known={p.known}
        knownAs={p.knownAs === short(p.known) ? t`The one you know` : p.knownAs}
        other={p.other}
      />
      <div className="sc-foot">
        <Button onClick={p.onKnown}>{p.star ? t`Use the old one` : t`Use the one I know`}</Button>
        <TextButton onClick={p.onOther}>
          {p.star ? t`They told me it changed` : t`Pay the new one`}
        </TextButton>
      </div>
    </Asking>
  )
}
