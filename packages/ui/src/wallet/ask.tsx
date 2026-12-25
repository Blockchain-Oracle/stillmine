/** Asking someone for money, and what a link from somebody else asks for. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { NETWORKS, type NetworkId } from '@stillmine/core/config'
import { toUnits } from '@stillmine/core/money'
import { isPaid } from '@stillmine/core/people'
import { type Ask, type Link as Asked, reallyBy, toLink, toPage } from '@stillmine/core/people/links'
import { readOutside } from '@stillmine/core/reach'
import { ltr } from '@stillmine/core/say'
import { parseAmount } from '@stillmine/core/send/check'
import { called as plainly, sendProblem, short } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useLocation } from 'wouter'
import { ChevronDown } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { AmountInput } from './amount.tsx'
import { useAroundWallet, useCalled, useHome, useNews, useOpenOn, useSaved, useWallet } from './bindings.tsx'
import { Code } from './code.tsx'
import { writeWho } from './draft.ts'
import { Page } from './frame.tsx'
import { openAsk, site } from './link.ts'
import {
  brief,
  CopyButton,
  exact,
  Fact,
  Facts,
  fromWhom,
  Logo,
  Net,
  Tag,
  TextButton,
  Wrong,
} from './pieces.tsx'
import { Rest } from './rest.tsx'

const codeOf = (coin?: string) => (!coin || coin === 'native' ? 'XLM' : (coin.split(':')[0] ?? coin))

export function AskPage() {
  const { owner, network, place } = useSaved()
  const { data: home } = useHome()
  const called = useCalled()
  const [, go] = useLocation()
  const [coin, setCoin] = useState('native')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const units = parseAmount(amount)
  const [made, setMade] = useState(false)
  /** The payment they asked for, and not some speck from a stranger. */
  const paid = useNews((n) => made && n.coin === coin && !!units && toUnits(n.amount) >= units)
  const code = codeOf(coin)
  const coins = home?.coins ?? []

  if (made && paid) {
    const got = ltr(`+${brief(paid.amount)} ${paid.code}`)
    const who = fromWhom(paid, called)
    return (
      <Page
        title={t`Paid`}
        back="/"
        end={<Net />}
        rest={
          <Rest lands>
            <Logo id={paid.coin} code={paid.code} />
          </Rest>
        }
      >
        <p className="wl-say" role="status">
          <span className="wl-news">{t`${got} from ${who}`}</span>
        </p>
        <div className="wl-foot">
          <Button onClick={() => go('/')}>{t`Done`}</Button>
        </div>
      </Page>
    )
  }
  if (made) {
    const ask: Ask = {
      to: owner,
      coin,
      amount: amount.replace(/\.$/, ''),
      network,
      ...(note.trim() && { note: note.trim() }),
    }
    const page = toPage(site, ask)
    const share = 'share' in navigator
    const what = ltr(`${exact(units ?? 0n)}\u00a0${code}`)
    return (
      <Page title={t`Ask for ${what}`} back={() => setMade(false)} end={<Net />}>
        <p className="wl-say">
          {note.trim() && `${note.trim()} · `}
          {place.friendbot ? t`Only a test wallet can pay this.` : t`Any Stellar wallet can scan this.`}
        </p>
        <Code text={toLink(ask)} name={t`Code asking for ${what}`} />
        <div className={share ? 'wl-foot wl-both' : 'wl-foot'}>
          <CopyButton text={page} half={share} link />
          {share && (
            <Button quiet onClick={() => void navigator.share({ url: page }).catch(() => undefined)}>
              {t`Share`}
            </Button>
          )}
        </div>
      </Page>
    )
  }
  return (
    <Page title={t`Ask for money`} back="/receive" end={<Net />}>
      <form
        className="contents"
        onSubmit={(e) => {
          e.preventDefault()
          if (units) setMade(true)
        }}
      >
        <AmountInput value={amount} code={code} onChange={setAmount} />
        {coins.length > 1 && (
          <label className="wl-row wl-pick mt-4">
            <Logo id={coin} code={code} />
            <span className="wl-name">
              {coin === 'native' ? 'Stellar Lumens' : code}
              <ChevronDown size={16} className="ms-1 !inline align-[-2px] text-soft" />
              <small>
                <Trans>Coin</Trans>
              </small>
            </span>
            {/* The device's own list, under the whole row. */}
            <select aria-label={t`Coin`} value={coin} onChange={(e) => setCoin(e.target.value)}>
              {coins.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}
                  {/* Two makers can use the same name. */}
                  {coins.some((x) => x.code === c.code && x.id !== c.id) &&
                    ` · ${short(c.id.split(':')[1] ?? '')}`}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="wl-field">
          <Tag on={!!note}>{t`For`}</Tag>
          <input
            className="w-full outline-none placeholder:text-soft"
            placeholder={t`What it’s for`}
            maxLength={80}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            autoComplete="off"
          />
        </label>
        <div className="wl-foot">
          <Button type="submit" disabled={!units}>
            {units ? t`Make the link` : sendProblem('no-amount', '').button}
          </Button>
        </div>
      </form>
    </Page>
  )
}

const no = (why: Extract<Asked, { kind: 'no' }>['why']): [title: string, text: string] =>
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
  })[why]

/** A link was opened, pasted or scanned. It's somebody's word, so they read it before it fills anything in. */
export function ArrivedPage({ link }: { link: Asked }) {
  const [, go] = useLocation()
  const { network } = useSaved()
  const close = () => openAsk(undefined)
  if (link.kind === 'no') {
    const [title, text] = no(link.why)
    return (
      <Page title={title} rest={<Rest asks />}>
        <p className="wl-say">{text}</p>
        <div className="wl-foot">
          <Button onClick={() => [close(), go('/')]}>{t`Close`}</Button>
        </div>
      </Page>
    )
  }
  const { ask, signed } = link
  if (ask.network && ask.network !== network) return <Elsewhere to={ask.network} close={close} />
  return <Reading ask={ask} signed={signed} close={close} />
}

function Elsewhere({ to, close }: { to: NetworkId; close: () => void }) {
  const { wallet } = useAroundWallet()
  const { wallets } = useWallet()
  const [, go] = useLocation()
  const open = useOpenOn(to)
  const there = wallets.find((w) => w.network === to)
  const test = NETWORKS[to].friendbot
  const leave = () => {
    close()
    go('/')
  }
  const says = test ? t`This wallet holds real money.` : t`This wallet holds test money.`
  const then = there
    ? t`“${there.name}” can pay it.`
    : open === false
      ? t`Stillmine isn’t open for real money yet.`
      : test
        ? t`You need a test wallet to pay it.`
        : t`A real-money one starts empty.`
  return (
    <Page title={test ? t`This is for test money` : t`This is for real money`} rest={<Rest asks />}>
      <p className="wl-say">
        {says} {then}
      </p>
      <div className="wl-foot">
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
            <TextButton onClick={leave}>{t`Not now`}</TextButton>
          </>
        ) : (
          <Button onClick={leave}>{t`Close`}</Button>
        )}
      </div>
    </Page>
  )
}

function Reading({
  ask,
  signed,
  close,
}: {
  ask: Ask
  signed?: Extract<Asked, { kind: 'ask' }>['signed']
  close: () => void
}) {
  const { id } = useSaved()
  const { data: home } = useHome()
  const called = useCalled()
  const [, go] = useLocation()
  const coin = ask.coin ?? 'native'
  const code = codeOf(coin)
  const has = !home || home.coins.some((c) => c.id === coin)
  /** The same name from another maker is another coin. */
  const twin = !has && home?.coins.some((c) => c.code === code)
  const leave = () => {
    close()
    go('/')
  }
  const {
    data: real,
    isError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ['signed', signed?.text, signed?.signature],
    queryFn: () => (signed ? reallyBy(signed, readOutside) : true),
    enabled: !!signed,
    ...{ retry: false, refetchInterval: false, gcTime: 0, meta: { passing: true } },
  })
  if (signed && real === false)
    return (
      <Page title={t`Don’t pay this`} rest={<Rest asks />}>
        <p className="wl-say">
          <Trans>It says it’s from {signed.by}. They don’t confirm it.</Trans>
        </p>
        <div className="wl-foot">
          <Button onClick={() => [close(), go('/')]}>{t`Close`}</Button>
        </div>
      </Page>
    )
  const next = () => {
    writeWho(id, ask.to, {
      ...{ coin, amount: ask.amount ?? '', item: undefined },
      ...(ask.memo && { memo: ask.memo.value, kind: ask.memo.kind, fixed: true }),
    })
    close()
    // The page that looks an address up goes on by itself when there's nothing to say about it.
    go('/send', { state: 'on' })
  }
  if (!has)
    return (
      <Page
        title={twin ? t`This is a different ${code}` : t`You don’t have ${code}`}
        back={leave}
        end={<Net />}
        rest={
          <Rest asks>
            <Logo id={coin} code={code} />
          </Rest>
        }
      >
        <p className="wl-say">
          {twin
            ? t`Another maker gave it the same name. Ask them for another link.`
            : t`Ask them for a link in another coin.`}
        </p>
        <div className="wl-foot">
          <Button onClick={leave}>{t`Close`}</Button>
        </div>
      </Page>
    )
  const known =
    called(ask.to) !== plainly(ask.to) || home?.history?.rows.some((r) => isPaid(r) && r.who === ask.to)
  return (
    <Page
      title={ask.amount ? t`Pay ${ltr(`${exact(toUnits(ask.amount))}\u00a0${code}`)}?` : t`Pay in ${code}`}
      back={leave}
      end={<Net />}
      mark={<Logo id={coin} code={code} />}
    >
      {!ask.amount && (
        <p className="wl-say">
          <Trans>You choose how much.</Trans>
        </p>
      )}
      {!known && !isError && (
        <p className="wl-note">
          <Trans>New to you. Check the address with them first.</Trans>
        </p>
      )}
      <Facts>
        <Fact name={t`To`} whole={ask.to}>
          {called(ask.to)}
        </Fact>
        {/* A link can say it's a refund, or that it's from us. So it's clear whose words these are. */}
        {ask.note && (
          <Fact name={t`They wrote`}>
            <bdi>{ask.note}</bdi>
          </Fact>
        )}
        {ask.memo && <Fact name={t`Memo`}>{ask.memo.value}</Fact>}
        {signed && (
          <Fact name={t`From`}>
            {isError ? t`${signed.by}, not checked` : real ? signed.by : t`Checking`}
          </Fact>
        )}
      </Facts>
      <div className="wl-foot">
        <Wrong>{isError && t`Couldn’t reach ${signed?.by ?? ''}. Don’t pay yet.`}</Wrong>
        {isError ? (
          <Button busy={isFetching} onClick={() => void refetch()}>
            {t`Try again`}
          </Button>
        ) : (
          <Button busy={!!signed && !real} onClick={next}>
            {t`Continue`}
          </Button>
        )}
      </div>
    </Page>
  )
}
