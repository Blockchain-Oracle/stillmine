/**
 * The page a link opens. Money somebody sent is their banknote, in their colour, with an empty frame: the face of
 * whoever takes it goes in there, and the note turns into their colour once Stellar has it. A request is a note of
 * their own, with whoever asks on it. It's all somebody's word, so it's read before anything happens.
 */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { NETWORKS, type NetworkId } from '@stillmine/core/config'
import { fromUnits, toUnits } from '@stillmine/core/money'
import { isPaid } from '@stillmine/core/people'
import { type Ask, type Link, reallyBy } from '@stillmine/core/people/links'
import { readOutside } from '@stillmine/core/reach'
import { holdings } from '@stillmine/core/read/holdings'
import { ltr } from '@stillmine/core/say'
import { goesByLink } from '@stillmine/core/send/check'
import type { Held } from '@stillmine/core/send/link'
import { called as plainly, short } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { type ReactNode, use, useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { AlertCircle, Link as Chain } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { TestMoney } from '../add.tsx'
import { amountOf, useBehind, useTake } from '../behind.ts'
import {
  useAroundWallet,
  useCalled,
  useHome,
  useMoney,
  useNetwork,
  useOpenOn,
  useSaved,
  useWallet,
} from '../bindings.tsx'
import { withMemo, writeWho } from '../draft.ts'
import { Face, inkOf } from '../face.tsx'
import { Title, useReadTo } from '../frame.tsx'
import { Gate, Onward } from '../gate/gate.tsx'
import { type Going, OnTheWay, type Way } from '../gate/way.tsx'
import { closeAsk, putOff, useAsked } from '../link.ts'
import { Name } from '../name.tsx'
import { codeOf, Details, exact, fullDate, memoSaid, offline, TextButton, Wrong } from '../pieces.tsx'
import { Line, Lines } from '../swap/deal.tsx'
import { Coin, fit, Note } from '../swap/note.tsx'
import { Ends } from './ends.tsx'
import { Portrait } from './portrait.tsx'
import '../swap/swap.css'
import './send.css'

/**
 * The note, what it means, and what to press. For somebody whose wallet isn't there yet, or was only just made for this,
 * it's a page like the others before a wallet is open: `way` is its picture, and `foot` the ways to a wallet.
 */
function Page({
  note,
  way,
  under,
  isNew,
  title,
  says,
  step,
  wrong,
  foot,
  children,
  acts,
}: {
  note: ReactNode
  way?: Way
  /** Whose it is, above the title. */
  under?: ReactNode
  isNew?: boolean | undefined
  title: string
  says?: ReactNode
  step?: string
  wrong?: ReactNode
  foot?: ReactNode
  children?: ReactNode
  acts?: ReactNode
}) {
  const page = useReadTo(step)
  const { friendbot, name } = NETWORKS[useNetwork()]
  const { wallet } = useWallet()
  const onward = use(Onward)
  if (way && (!wallet || isNew))
    return (
      <Gate
        onSlide={onward && ((by) => by > 0 && onward())}
        side={
          onward && (
            <button type="button" className="gt-what" onClick={onward}>
              {t`What’s Stillmine?`}
            </button>
          )
        }
        of={typeof way === 'string' ? undefined : way.who}
        art={<OnTheWay way={way} />}
        {...{ step, under, title, says }}
        acts={
          foot ?? (
            <>
              <Wrong>{wrong}</Wrong>
              {acts}
            </>
          )
        }
      >
        {children && <div className="gt-body">{children}</div>}
      </Gate>
    )
  return (
    <main className="sc sw py op" ref={page}>
      <header className="sc-top sw-top">
        <Name />
        {friendbot && <span>{name}</span>}
      </header>
      <div className="sw-main py-main">
        {note}
        <div className="op-says">
          <Title className="">{title}</Title>
          {says && <p role="status">{says}</p>}
        </div>
        {children}
        {foot ?? (
          <div className="py-go">
            <Wrong>{wrong}</Wrong>
            {acts}
          </div>
        )}
      </div>
    </main>
  )
}

/** Where money would be, and there's none to show. */
const Blank = ({ bad }: { bad?: boolean }) => (
  <div className="op-blank" aria-hidden="true">
    {bad ? <AlertCircle size={34} /> : <Chain size={34} />}
  </div>
)
/** Nothing to do here but read it. */
const Nope = ({ title, bad, children }: { title: string; bad?: boolean; children: ReactNode }) => (
  <Page
    note={<Blank {...(bad && { bad })} />}
    way={bad ? 'bad' : 'none'}
    title={title}
    says={children}
    acts={<Button onClick={closeAsk}>{t`Close`}</Button>}
  />
)

/** How much, and of what. Without an amount only the coin is known. */
const Sum = ({
  amount,
  coin,
  code,
  worth,
}: {
  amount?: string | undefined
  coin: string
  code: string
  worth?: string | undefined
}) => (
  <>
    {amount && (
      <p className="sw-amount py-amount">
        <span style={fit(exact(toUnits(amount)).length)}>{exact(toUnits(amount))}</span>
      </p>
    )}
    <p className="py-worth op-coin">
      <Coin of={{ coin, at: 'stellar' }} size={24} />
      <b>{code}</b>
      {worth && <span>{worth}</span>}
    </p>
  </>
)
/** In their own money. Only a wallet that's open has read what coins cost. */
function useCosts() {
  const { data: home } = useHome()
  const { money } = useMoney()
  return (amount: string | undefined, coin: string) => {
    const usd = home?.prices[coin]?.usd
    return amount && usd !== undefined ? money(Number(amount) * usd) : undefined
  }
}

/**
 * A link was opened, pasted or scanned. `first`: the ways to a wallet, for someone who has none.
 */
export function Arrived({ link, first }: { link: Link; first?: ReactNode }) {
  const network = useNetwork()
  if (link.kind === 'no') {
    const [title, text] = no(link.why)
    return <Nope title={title}>{text}</Nope>
  }
  if (link.kind === 'take')
    return link.network === network ? (
      <Taking key={link.text} text={link.text} first={first} />
    ) : (
      <Elsewhere to={link.network} brings />
    )
  const { ask, signed } = link
  if (ask.network && ask.network !== network) return <Elsewhere to={ask.network} />
  return <Reading {...{ ask, signed, first }} />
}

const no = (why: Extract<Link, { kind: 'no' }>['why']): [title: string, text: string] =>
  ({
    transaction: [
      t`We can’t pay this link`,
      t`Another app wrote it, and it isn’t a plain payment. Ask for one.`,
    ] as [string, string],
    'sends-back': [
      t`We can’t pay this link`,
      t`It sends your approval to a stranger’s server. Ask for a plain one.`,
    ] as [string, string],
    network: [t`Not a network we know`, t`Ask them for a link on Mainnet.`] as [string, string],
    broken: [t`This link is broken`, t`Ask them for a new one.`] as [string, string],
    cut: [t`Part of this link is missing`, t`Some apps cut a long link short. Ask them for it again.`] as [
      string,
      string,
    ],
  })[why]

/** `brings`: it's money for them, and not something to pay. */
function Elsewhere({ to, brings }: { to: NetworkId; brings?: boolean }) {
  const { wallet } = useAroundWallet()
  const { wallets, wallet: here } = useWallet()
  const [, go] = useLocation()
  const open = useOpenOn(to)
  const there = wallets.find((w) => w.network === to)
  const { friendbot: test, name: net } = NETWORKS[to]
  const then = there
    ? brings
      ? t`“${there.name}” can take it.`
      : t`“${there.name}” can pay it.`
    : open === false
      ? t`Stillmine isn’t open on ${net} yet.`
      : brings
        ? t`You need a ${net} wallet to take it.`
        : test
          ? t`You need a ${net} wallet to pay it.`
          : t`A new ${net} wallet starts empty.`
  return (
    <Page
      note={<Blank />}
      way="none"
      title={brings ? t`This money is on ${net}` : t`This is for ${net}`}
      says={
        <>
          {here && t`This wallet is on ${NETWORKS[here.network].name}.`} {then}
        </>
      }
      acts={
        there || open !== false ? (
          <>
            <Button
              busy={!there && open === undefined}
              onClick={() => {
                go('/', { replace: true })
                void wallet.turn(to)
              }}
            >
              {there ? t`Switch to ${there.name}` : t`Add a ${net} wallet`}
            </Button>
            <TextButton onClick={brings ? putOff : closeAsk}>{t`Not now`}</TextButton>
          </>
        ) : (
          <Button onClick={closeAsk}>{t`Close`}</Button>
        )
      }
    />
  )
}

/* Money somebody sent */

/**
 * `is`: where the money is. `open` at the link, `taking` on its way to them, `in` their wallet, or `over` when somebody
 * else has it. `by`: whoever's face goes in the frame.
 */
function Sent({
  h,
  is,
  by,
  worth,
  own,
  called = plainly,
}: {
  h: Held
  is: 'open' | 'taking' | 'in' | 'over'
  by?: { of: string; name?: string | undefined } | undefined
  worth?: string | undefined
  /** They sent it themselves. */
  own?: boolean
  called?: (address: string) => string
}) {
  const from = called(h.by)
  const known = from === short(h.by) ? undefined : from
  return (
    // At the link it isn't theirs yet, so it isn't in their colour either.
    <div className="py-bill op-note" data-is={is} data-ink={is === 'in' ? undefined : inkOf(h.by)}>
      <Note place="stellar" owner={h.by}>
        <p className="op-from">
          <Face of={h.by} name={known} size={28} />
          <span>{own ? t`By link` : known ? t`${known} sent you` : t`Sent to you`}</span>
        </p>
        <div className="py-who">
          <Portrait of={by?.of} name={by?.name} by={h.address} size={96} />
        </div>
        <Sum amount={fromUnits(toUnits(h.amount))} coin={h.coin.id} code={h.coin.code} {...{ worth }} />
      </Note>
    </div>
  )
}
/** Before Stellar has said what's there. It has no colour yet. */
const Unread = () => (
  <div className="py-bill op-note" data-is="unread">
    <Note place="stellar" owner="">
      <p className="op-from">{t`Sent to you`}</p>
      <div className="py-who">
        <Portrait by="" size={96} />
      </div>
      <p className="sw-amount py-amount">
        <span className="ghost" />
      </p>
      <p className="py-worth op-coin" />
    </Note>
  </div>
)

const wayOf = (h: Held, is: Going['is'], to?: string): Going => ({
  ...{ is, who: h.by, to },
  ...{ coin: h.coin.id, code: h.coin.code },
})

const GoesBack = ({ h }: { h: Held }) => (
  <Line name={t`Goes back`}>
    {fullDate(h.until)}
    <small>{t`If nobody takes it`}</small>
  </Line>
)

function Taking({ text, first }: { text: string; first?: ReactNode }) {
  const q = useBehind(text)
  const { online } = useAround()
  const asked = useAsked()
  const h = q.data
  if (h && !goesByLink(q.from?.network ?? 'mainnet', h.coin.id))
    return (
      <Nope title={t`Not money we know`} bad>
        <Trans>Anyone can make a coin and call it {h.coin.code}. Don’t send anything for it.</Trans>
      </Nope>
    )
  if (h && first)
    return h.state === 'open' ? (
      <Page
        note={<Sent h={h} is="open" />}
        way={wayOf(h, 'waits')}
        under={t`Sent to you`}
        title={t`${amountOf(h)} for you`}
        says={t`Make a wallet and it goes straight in. About 20 seconds, with your face or finger.`}
        foot={first}
      >
        <Lines>
          <GoesBack h={h} />
        </Lines>
      </Page>
    ) : (
      <Gone h={h} />
    )
  if (h) return <InWallet {...{ h, text }} />
  const before = asked?.held
  const its = {
    note: before ? <Sent h={before} is="open" /> : <Unread />,
    way: before ? wayOf(before, 'waits') : ('none' as const),
  }
  if (q.isError || !online)
    return (
      <Page
        {...its}
        title={online ? t`Couldn’t reach Stellar` : t`You’re offline`}
        says={t`So we can’t see this money yet. We keep the link here for a day.`}
        acts={
          <>
            <Button busy={q.isFetching && online} disabled={!online} onClick={() => void q.refetch()}>
              {t`Try again`}
            </Button>
            <TextButton onClick={putOff}>{t`Not now`}</TextButton>
          </>
        }
      />
    )
  if (h === null && !q.looking)
    return (
      <Nope title={t`Nothing at this link`}>{t`Check that you have all of it, or ask for a new one.`}</Nope>
    )
  return (
    <Page
      {...its}
      way={before ? its.way : 'reads'}
      title={t`Looking at your link`}
      says={t`This takes a few seconds.`}
    />
  )
}

/** Taken, or gone home, or gone with nobody knowing yet which of the two. `mine`: this wallet, which may be the one that took it. */
function Gone({
  h,
  mine,
  onDone = closeAsk,
}: {
  h: Held
  mine?: { of: string; name: string }
  onDone?: () => void
}) {
  const took = h.state === 'taken'
  const me = took && !!mine && h.to === mine.of
  return (
    <Page
      note={<Sent h={h} is={me ? 'in' : 'over'} by={me ? mine : took && h.to ? { of: h.to } : undefined} />}
      way={wayOf(h, h.state === 'back' ? 'back' : 'over', took ? h.to : undefined)}
      under={amountOf(h)}
      title={
        me
          ? t`You already took this`
          : took
            ? t`Somebody already took this`
            : h.state === 'back'
              ? t`This went back`
              : t`It isn’t there any more`
      }
      says={
        !me &&
        (took
          ? t`Whoever opens a link first can take it. If it wasn’t you, tell whoever sent it.`
          : h.state === 'back'
            ? t`It’s with whoever sent it. Ask them for a new link.`
            : t`Somebody took it, or it went back. Ask whoever sent it.`)
      }
      acts={<Button onClick={onDone}>{mine ? t`Open my wallet` : t`Close`}</Button>}
    >
      <Lines>
        {h.over && <Line name={took ? t`Taken` : t`Went back`}>{fullDate(h.over)}</Line>}
        <Line name={t`Sent by`}>
          <Ends of={h.by} />
        </Line>
      </Lines>
    </Page>
  )
}

/** They have a wallet, and it's open. */
function InWallet({ h, text }: { h: Held; text: string }) {
  const { owner, name } = useSaved()
  const { data: mine, isFetching } = useHome()
  const called = useCalled()
  const costs = useCosts()
  const [, go] = useLocation()
  const [showing, setShowing] = useState(false)
  const row = mine?.history?.rows.find((r) => r.link?.address === h.address)
  // Its own page, once the history has it. The list, if it never does.
  const shows = showing && (row || !isFetching)
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when it's known
  useEffect(() => {
    if (!shows) return
    closeAsk()
    go(row ? `/activity/${encodeURIComponent(row.id)}` : '/activity')
  }, [shows])
  const [taking, setTaking] = useState(false)
  // It may have been pasted into Pay, or opened over any other page. Both buttons say "my wallet", so that's where they go.
  const home = (first: () => void) => () => {
    first()
    go('/')
  }
  if (taking) return <Take {...{ h, text }} onDone={home(closeAsk)} onLater={home(putOff)} />
  if (h.state !== 'open') return <Gone h={h} mine={{ of: owner, name }} onDone={home(closeAsk)} />
  const own = h.by === owner
  const note = <Sent {...{ h, called, own }} is="open" worth={costs(h.amount, h.coin.id)} />
  if (own)
    return (
      <Page
        {...{ note }}
        title={t`You sent this`}
        says={t`It’s for whoever you give the link to. You can cancel it in Activity.`}
        acts={
          <>
            <Button busy={showing} onClick={() => setShowing(true)}>
              {t`Show it in Activity`}
            </Button>
            <TextButton onClick={closeAsk}>{t`Close`}</TextButton>
          </>
        }
      >
        <Lines>
          <GoesBack h={h} />
        </Lines>
      </Page>
    )
  if (mine && h.coin.id !== 'native' && !mine.coins.some((c) => c.id === h.coin.id))
    return (
      <Page
        {...{ note }}
        title={t`This wallet has no room for ${h.coin.code}`}
        says={<Trans>Add {h.coin.code} first. We keep this link on Home for a day.</Trans>}
        acts={
          <>
            <Button
              onClick={() => {
                putOff()
                go('/protection/coin', { state: { typed: h.coin.id, meant: h.coin.id } })
              }}
            >
              {t`Add ${h.coin.code}`}
            </Button>
            <TextButton onClick={putOff}>{t`Not now`}</TextButton>
          </>
        }
      >
        <Lines>
          <GoesBack h={h} />
        </Lines>
      </Page>
    )
  return (
    <Page
      {...{ note }}
      title={t`Put it in this wallet?`}
      acts={
        <>
          <Button onClick={() => setTaking(true)}>{t`Take it`}</Button>
          <TextButton onClick={putOff}>{t`Not now`}</TextButton>
        </>
      }
    >
      <Lines>
        <Line name={t`Sent by`}>
          <Ends of={h.by} />
        </Line>
        <GoesBack h={h} />
      </Lines>
    </Page>
  )
}

/** From the press until the money is in. `isNew`: the wallet was made for this, a moment ago. */
function Take({
  h,
  text,
  isNew,
  onDone,
  onLater,
}: {
  h: Held
  text: string
  isNew?: boolean
  onDone: () => void
  onLater: () => void
}) {
  const { owner, name } = useSaved()
  const { online } = useAround()
  const called = useCalled()
  const costs = useCosts()
  const { is, slow, start } = useTake(h, text)
  const mine = { of: owner, name }
  if (typeof is === 'object' && 'gone' in is) return <Gone h={is.gone} {...{ mine, onDone }} />
  const note = (where: 'open' | 'taking' | 'in') => (
    <Sent
      {...{ h, called }}
      is={where}
      by={where === 'open' ? undefined : mine}
      worth={costs(h.amount, h.coin.id)}
    />
  )
  if (is === 'taken')
    return (
      <Page
        note={note('in')}
        way={wayOf(h, 'lands')}
        isNew={isNew}
        title={isNew ? t`Your wallet is ready` : t`It’s yours`}
        says={
          isNew
            ? t`${amountOf(h)} is in it. Only your passkey can move it.`
            : t`The link is empty now. Only your passkey can move this money.`
        }
        acts={<Button onClick={onDone}>{t`Open my wallet`}</Button>}
      />
    )
  if (is === 'taking')
    return (
      <Page
        note={note('taking')}
        way={wayOf(h, 'waits')}
        isNew={isNew}
        title={t`Putting it in your wallet`}
        says={
          !online
            ? t`You’re offline. We look again when you’re back.`
            : slow
              ? t`Taking longer than usual. You can close this.`
              : t`Takes under 10 seconds.`
        }
        acts={
          (slow || !online) && (
            // It goes on without this page. If it doesn't get there, the link is on Home.
            <Button quiet onClick={onLater}>{t`Open my wallet`}</Button>
          )
        }
      />
    )
  return (
    <Page
      note={note('open')}
      way={wayOf(h, 'waits')}
      isNew={isNew}
      title={is === 'unsent' ? t`Couldn’t reach Stellar` : t`That didn’t work`}
      says={
        is === 'unsent'
          ? t`Nothing was sent. We keep the link here for a day.`
          : t`The money is still there, and still yours to take.`
      }
      wrong={!online && offline()}
      acts={
        <>
          <Button disabled={!online} onClick={() => void start()}>
            {t`Try again`}
          </Button>
          <TextButton onClick={onLater}>{t`Not now`}</TextButton>
        </>
      }
    >
      {typeof is === 'object' && is.still && <Details>{is.still}</Details>}
      <Lines>
        <GoesBack h={h} />
      </Lines>
    </Page>
  )
}

/** Their wallet was made to have this money, so it goes in by itself. */
export function IntoNew({ text, onDone }: { text: string; onDone: () => void }) {
  const q = useBehind(text)
  const asked = useAsked()
  const { owner, name } = useSaved()
  // Seen before the wallet was made. If it's gone since, taking it finds that out.
  const [known, setKnown] = useState(asked?.held?.state === 'open' ? asked.held : undefined)
  if (!known && q.data?.state === 'open') setKnown(q.data)
  const done = () => {
    closeAsk()
    onDone()
  }
  const later = () => {
    putOff()
    onDone()
  }
  if (known) return <Take {...{ text }} h={known} isNew onDone={done} onLater={later} />
  if (q.data) return <Gone h={q.data} mine={{ of: owner, name }} onDone={done} />
  return (
    <Page
      note={<Unread />}
      way={q.isError ? 'none' : 'reads'}
      isNew
      title={t`Your wallet is ready`}
      says={q.isError ? t`We couldn’t see the money at your link yet.` : t`Looking at your link.`}
      acts={<Button quiet onClick={later}>{t`Open my wallet`}</Button>}
    />
  )
}

/* Somebody asks for money */

type Signed = Extract<Link, { kind: 'ask' }>['signed']
/** Whether the site it names really wrote it. Undefined while that's being asked, and for a link that names nobody. */
const useSigned = (signed: Signed) =>
  useQuery({
    queryKey: ['signed', signed?.text, signed?.signature],
    queryFn: () => (signed ? reallyBy(signed, readOutside) : true),
    enabled: !!signed,
    ...{ retry: false, refetchInterval: false, gcTime: 0, meta: { passing: true } },
  })

/** Whoever gets it is the portrait, the same as on the page where an amount is written. */
function Wanted({
  ask,
  owner,
  name,
  worth,
}: {
  ask: Ask
  owner: string
  /** Left out where the whole address is under the note. */
  name?: string | undefined
  worth?: string | undefined
}) {
  const known = name === short(ask.to) ? undefined : name
  return (
    <div className="py-bill op-note">
      <Note place="stellar" owner={owner}>
        <div className="py-who">
          <Portrait of={ask.to} name={known} size={96} />
          {name && <b>{known ?? <bdi>{name}</bdi>}</b>}
        </div>
        <Sum amount={ask.amount} coin={ask.coin ?? 'native'} code={codeOf(ask.coin)} {...{ worth }} />
      </Note>
    </div>
  )
}

function Reading({ ask, signed, first }: { ask: Ask; signed: Signed; first?: ReactNode }) {
  const site = useSigned(signed)
  if (signed && site.data === false)
    return (
      <Nope title={t`Don’t pay this`} bad>
        <Trans>It says it’s from {signed.by}. They don’t confirm it.</Trans>
      </Nope>
    )
  /** A link can say it's a refund, or that it's from us. So it's clear whose words these are. */
  const theirs = (
    <>
      {ask.note && (
        <Line name={t`They wrote`}>
          <bdi>{ask.note}</bdi>
        </Line>
      )}
      {signed && (
        <Line name={t`From`}>
          {site.isError ? t`${signed.by}, not checked` : site.data ? signed.by : t`Checking`}
        </Line>
      )}
    </>
  )
  if (!first) return <Paying {...{ ask, signed, site, theirs }} />
  return (
    <Page
      note={<Wanted {...{ ask }} owner={ask.to} name={plainly(ask.to)} />}
      way={{ is: 'asks', who: ask.to, coin: ask.coin ?? 'native', code: codeOf(ask.coin) }}
      under={ask.amount && t`To ${plainly(ask.to)}`}
      title={
        ask.amount
          ? t`Pay ${ltr(`${exact(toUnits(ask.amount))} ${codeOf(ask.coin)}`)}`
          : t`Pay ${plainly(ask.to)}`
      }
      says={t`Make a wallet first, in about 20 seconds, with your face or finger. Then add money and pay.`}
      foot={first}
    >
      {(ask.note || signed) && <Lines>{theirs}</Lines>}
    </Page>
  )
}

function Paying({
  ask,
  signed,
  site,
  theirs,
}: {
  ask: Ask
  signed: Signed
  site: ReturnType<typeof useSigned>
  theirs: ReactNode
}) {
  const { id, owner, place } = useSaved()
  const { data: home, isError } = useHome()
  const { actions } = useWallet()
  const called = useCalled()
  const costs = useCosts()
  const [, go] = useLocation()
  const coin = ask.coin ?? 'native'
  const code = codeOf(coin)
  const list = home && holdings(home, actions)
  const mine = list?.find((c) => c.id === coin)
  const missing = mine && ask.amount ? toUnits(ask.amount) - mine.free : 0n
  const name = called(ask.to)
  const noteOf = (name?: string) => <Wanted {...{ ask, owner, name }} worth={costs(ask.amount, coin)} />
  const note = noteOf(name)
  if (list && !mine) {
    /** The same name from another maker is another coin. */
    const twin = list.some((c) => c.code === code)
    return (
      <Page
        {...{ note }}
        title={twin ? t`This is a different ${code}` : t`You don’t have ${code}`}
        says={
          twin
            ? t`Another maker gave it the same name. Ask them for another link.`
            : t`Ask them for a link in another coin.`
        }
        acts={<Button onClick={closeAsk}>{t`Close`}</Button>}
      />
    )
  }
  if (missing > 0n)
    return (
      <Page
        {...{ note }}
        step="short"
        title={t`You need ${ltr(`${exact(missing)}\u00a0${code}`)} more`}
        says={t`We keep this payment on Home for a day.`}
        acts={
          <>
            {place.friendbot && coin === 'native' ? (
              <TestMoney />
            ) : (
              <Button onClick={() => [putOff(), go('/receive')]}>{t`Add money`}</Button>
            )}
            <div className="sc-pairs">
              <TextButton onClick={() => [putOff(), go('/')]}>{t`Open my wallet`}</TextButton>
              <TextButton onClick={closeAsk}>{t`Don’t pay`}</TextButton>
            </div>
          </>
        }
      >
        {(ask.note || signed) && <Lines>{theirs}</Lines>}
      </Page>
    )
  const known =
    called(ask.to) !== plainly(ask.to) || home?.history?.rows.some((r) => isPaid(r) && r.who === ask.to)
  const next = () => {
    writeWho(id, ask.to, {
      ...{ coin, amount: ask.amount ?? '', item: undefined },
      ...(ask.memo && { ...withMemo(ask.memo), fixed: true }),
    })
    closeAsk()
    // The note stays where it is and the last look opens over it. Whatever is wrong sends them to the page that says so.
    go(ask.amount ? '/send/check' : '/send/amount')
  }
  return (
    <Page
      note={noteOf(name === short(ask.to) ? undefined : name)}
      step="pay"
      title={t`Pay this?`}
      says={
        (!ask.amount || !known) &&
        [!ask.amount && t`You choose how much.`, !known && t`New to you. Check the address with them first.`]
          .filter(Boolean)
          .join(' ')
      }
      wrong={site.isError && t`Couldn’t reach ${signed?.by ?? ''}. Don’t pay yet.`}
      acts={
        <>
          {site.isError ? (
            <Button busy={site.isFetching} onClick={() => void site.refetch()}>
              {t`Try again`}
            </Button>
          ) : (
            // Until their money has been read, nobody knows whether they can pay it.
            <Button busy={(!!signed && !site.data) || (!home && !isError)} onClick={next}>
              {t`Continue`}
            </Button>
          )}
          <TextButton onClick={closeAsk}>{t`Don’t pay`}</TextButton>
        </>
      }
    >
      <Lines>
        {theirs}
        <Line name={t`Address`}>
          <Ends of={ask.to} />
        </Line>
        {ask.memo && <Line name={t`Memo`}>{memoSaid(ask.memo)}</Line>}
      </Lines>
    </Page>
  )
}
