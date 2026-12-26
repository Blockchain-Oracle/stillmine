/**
 * What a link from somebody else asks for. The amount is on top from the moment the link opens until it's paid or put
 * away, and a wallet to pay it with gets made under it.
 */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { NETWORKS, type NetworkId } from '@stillmine/core/config'
import { toUnits } from '@stillmine/core/money'
import { isPaid } from '@stillmine/core/people'
import { type Ask, type Link, reallyBy } from '@stillmine/core/people/links'
import { readOutside } from '@stillmine/core/reach'
import { holdings } from '@stillmine/core/read/holdings'
import { ltr } from '@stillmine/core/say'
import { called as plainly } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { lazy, type ReactNode, Suspense } from 'react'
import { useLocation } from 'wouter'
import { Button } from '../parts.tsx'
import { TestMoney } from './add.tsx'
import {
  useAroundWallet,
  useCalled,
  useHome,
  useNetwork,
  useOpenOn,
  useSaved,
  useWallet,
} from './bindings.tsx'
import { withMemo, writeWho } from './draft.ts'
import { Coins } from './drawn.tsx'
import { Title } from './frame.tsx'
import { type Asked, closeAsk, putOff } from './link.ts'
import { codeOf, exact, Fact, Facts, memoSaid, TextButton, Wrong } from './pieces.tsx'
import { useStands } from './protection/own.tsx'
import { Opening, Scene } from './scene.tsx'

const Taking = lazy(() => import('./taking.tsx'))

/** What they were asked for, where their money will be. Nothing when the link leaves the amount to them. */
export const onTop = (asked: Pick<Asked, 'link' | 'held'> | undefined, called = plainly) =>
  asked?.link.kind === 'take'
    ? asked.held && sentIn(asked.held, called)
    : asked?.link.kind === 'ask' && asked.link.ask.amount
      ? {
          above: t`To ${called(asked.link.ask.to)}`,
          held: <Coins amount={exact(toUnits(asked.link.ask.amount))} code={codeOf(asked.link.ask.coin)} />,
        }
      : undefined

/** What somebody sent. Their address says nothing to whoever doesn't know them, so it isn't what's on top. */
export const sentIn = (h: NonNullable<Asked['held']>, called = plainly) => ({
  above: called(h.by) === plainly(h.by) ? t`Sent to you` : t`${called(h.by)} sent you`,
  held: <Coins amount={exact(toUnits(h.amount))} code={h.coin.code} />,
})

/** Nothing to do here but read it. */
const Nope = ({ title, children }: { title: string; children: ReactNode }) => (
  <Scene title={title}>
    <p className="sc-say">{children}</p>
    <div className="sc-foot">
      <Button onClick={closeAsk}>{t`Close`}</Button>
    </div>
  </Scene>
)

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
    network: [t`Not a network we know`, t`Ask them for a link on Stellar’s main network.`] as [
      string,
      string,
    ],
    broken: [t`This link is broken`, t`Ask them for a new one.`] as [string, string],
    cut: [t`Part of this link is missing`, t`Some apps cut a long link short. Ask them for it again.`] as [
      string,
      string,
    ],
  })[why]

/**
 * A link was opened, pasted or scanned. It's somebody's word, so they read it before it fills anything in. `first`: the
 * ways to a wallet, for someone who has none.
 */
export function Arrived({ link, first }: { link: Link; first?: ReactNode }) {
  const network = useNetwork()
  if (link.kind === 'no') {
    const [title, text] = no(link.why)
    return <Nope title={title}>{text}</Nope>
  }
  if (link.kind === 'take')
    return link.network === network ? (
      <Suspense fallback={<Opening />}>
        <Taking key={link.text} text={link.text} first={first} />
      </Suspense>
    ) : (
      <Elsewhere to={link.network} brings />
    )
  const { ask, signed } = link
  if (ask.network && ask.network !== network) return <Elsewhere to={ask.network} />
  return <Reading {...{ ask, signed, first }} />
}

/** `brings`: it's money for them, and not something to pay. */
function Elsewhere({ to, brings }: { to: NetworkId; brings?: boolean }) {
  const { wallet } = useAroundWallet()
  const { wallets, wallet: here } = useWallet()
  const [, go] = useLocation()
  const open = useOpenOn(to)
  const there = wallets.find((w) => w.network === to)
  const test = NETWORKS[to].friendbot
  const then = there
    ? brings
      ? t`“${there.name}” can take it.`
      : t`“${there.name}” can pay it.`
    : open === false
      ? t`Stillmine isn’t open for real money yet.`
      : test
        ? brings
          ? t`You need a test wallet to take it.`
          : t`You need a test wallet to pay it.`
        : brings
          ? t`You need a real-money one to take it.`
          : t`A real-money one starts empty.`
  return (
    <Scene
      title={
        brings
          ? test
            ? t`This is test money`
            : t`This is real money`
          : test
            ? t`This is for test money`
            : t`This is for real money`
      }
    >
      <p className="sc-say">
        {here && (test ? t`This wallet holds real money.` : t`This wallet holds test money.`)} {then}
      </p>
      <div className="sc-foot">
        {there || open !== false ? (
          <>
            <Button
              busy={!there && open === undefined}
              onClick={() => {
                go('/', { replace: true })
                if (there) void wallet.pick(there)
                else wallet.add(to)
              }}
            >
              {there ? t`Switch to ${there.name}` : test ? t`Add a test wallet` : t`Add a real-money wallet`}
            </Button>
            <TextButton onClick={brings ? putOff : closeAsk}>{t`Not now`}</TextButton>
          </>
        ) : (
          <Button onClick={closeAsk}>{t`Close`}</Button>
        )}
      </div>
    </Scene>
  )
}

type Signed = Extract<Link, { kind: 'ask' }>['signed']
/** Whether the site it names really wrote it. Undefined while that's being asked, and for a link that names nobody. */
const useSigned = (signed: Signed) =>
  useQuery({
    queryKey: ['signed', signed?.text, signed?.signature],
    queryFn: () => (signed ? reallyBy(signed, readOutside) : true),
    enabled: !!signed,
    ...{ retry: false, refetchInterval: false, gcTime: 0, meta: { passing: true } },
  })

function Reading({ ask, signed, first }: { ask: Ask; signed: Signed; first?: ReactNode }) {
  const site = useSigned(signed)
  if (signed && site.data === false)
    return (
      <Nope title={t`Don’t pay this`}>
        <Trans>It says it’s from {signed.by}. They don’t confirm it.</Trans>
      </Nope>
    )
  /** A link can say it's a refund, or that it's from us. So it's clear whose words these are. */
  const theirs = (
    <>
      {ask.note && (
        <Fact name={t`They wrote`}>
          <bdi>{ask.note}</bdi>
        </Fact>
      )}
      {signed && (
        <Fact name={t`From`}>
          {site.isError ? t`${signed.by}, not checked` : site.data ? signed.by : t`Checking`}
        </Fact>
      )}
    </>
  )
  if (!first) return <Paying {...{ ask, signed, site, theirs }} />
  const top = onTop({ link: { kind: 'ask', ask } })
  return (
    <Scene says="" {...(top ?? { above: t`To ${plainly(ask.to)}`, title: t`Pay in ${codeOf(ask.coin)}` })}>
      <Title className="sc-title">{t`Make a wallet to pay this`}</Title>
      <p className="sc-say">
        <Trans>It takes about 20 seconds, with your face or finger. Then you add money and pay.</Trans>
      </p>
      {(ask.note || signed) && <Facts>{theirs}</Facts>}
      {first}
    </Scene>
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
  const { id, place } = useSaved()
  const { data: home, isError } = useHome()
  const { actions } = useWallet()
  const called = useCalled()
  const state = useStands()
  const [, go] = useLocation()
  const coin = ask.coin ?? 'native'
  const code = codeOf(coin)
  const list = home && holdings(home, actions)
  const mine = list?.find((c) => c.id === coin)
  const missing = mine && ask.amount ? toUnits(ask.amount) - mine.free : 0n
  const top = {
    ...{ state, says: mine ? t`${ltr(`${exact(mine.free)} ${code}`)} to spend` : '' },
    ...(onTop({ link: { kind: 'ask', ask } }, called) ?? {
      above: t`To ${called(ask.to)}`,
      title: t`Pay in ${code}`,
    }),
  }
  if (list && !mine) {
    /** The same name from another maker is another coin. */
    const twin = list.some((c) => c.code === code)
    return (
      <Scene {...top}>
        <Title className="sc-title">
          {twin ? t`This is a different ${code}` : t`You don’t have ${code}`}
        </Title>
        <p className="sc-say">
          {twin
            ? t`Another maker gave it the same name. Ask them for another link.`
            : t`Ask them for a link in another coin.`}
        </p>
        <div className="sc-foot">
          <Button onClick={closeAsk}>{t`Close`}</Button>
        </div>
      </Scene>
    )
  }
  if (missing > 0n)
    return (
      <Scene {...top} step="short">
        <Title className="sc-title">{t`You need ${ltr(`${exact(missing)}\u00a0${code}`)} more`}</Title>
        <p className="sc-say">
          <Trans>We keep this payment on Home for a day.</Trans>
        </p>
        {(ask.note || signed) && <Facts>{theirs}</Facts>}
        <div className="sc-foot">
          {place.friendbot && coin === 'native' ? (
            <TestMoney />
          ) : (
            <Button onClick={() => [putOff(), go('/receive')]}>{t`Add money`}</Button>
          )}
          <div className="sc-pairs">
            <TextButton onClick={() => [putOff(), go('/')]}>{t`Open my wallet`}</TextButton>
            <TextButton onClick={closeAsk}>{t`Don’t pay`}</TextButton>
          </div>
        </div>
      </Scene>
    )
  const known =
    called(ask.to) !== plainly(ask.to) || home?.history?.rows.some((r) => isPaid(r) && r.who === ask.to)
  const next = () => {
    writeWho(id, ask.to, {
      ...{ coin, amount: ask.amount ?? '', item: undefined },
      ...(ask.memo && { ...withMemo(ask.memo), fixed: true }),
    })
    closeAsk()
    // The page that looks an address up goes on by itself when there's nothing to say about it.
    go('/send', { state: 'on' })
  }
  return (
    <Scene {...top} step="pay">
      <Title className="sc-title">{t`Pay this?`}</Title>
      {(!ask.amount || !known) && (
        <p className="sc-say">
          {!ask.amount && <Trans>You choose how much.</Trans>}{' '}
          {!known && <Trans>New to you. Check the address with them first.</Trans>}
        </p>
      )}
      <Facts>
        <Fact name={t`Address`} whole={ask.to}>
          {null}
        </Fact>
        {theirs}
        {ask.memo && <Fact name={t`Memo`}>{memoSaid(ask.memo)}</Fact>}
      </Facts>
      <div className="sc-foot">
        <Wrong>{site.isError && t`Couldn’t reach ${signed?.by ?? ''}. Don’t pay yet.`}</Wrong>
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
      </div>
    </Scene>
  )
}
