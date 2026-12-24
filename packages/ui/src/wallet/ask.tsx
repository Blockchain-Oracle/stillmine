/** Asking someone for money, and what a link from somebody else asks for. */

import { NETWORKS, type NetworkId } from '@stillmine/core/config'
import { toUnits } from '@stillmine/core/money'
import { isPaid } from '@stillmine/core/people'
import { type Ask, type Link as Asked, reallyBy, toLink, toPage } from '@stillmine/core/people/links'
import { readOutside } from '@stillmine/core/reach'
import { parseAmount } from '@stillmine/core/send/check'
import { called as plainly, short } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useLocation } from 'wouter'
import { AlertCircle, CheckCircle, ChevronDown } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { AmountInput } from './amount.tsx'
import { useAroundWallet, useCalled, useHome, useNews, useOpenOn, useSaved, useWallet } from './bindings.tsx'
import { Code } from './code.tsx'
import { writeWho } from './draft.ts'
import { Page } from './frame.tsx'
import { openAsk, site } from './link.ts'
import { brief, CopyButton, Fact, Facts, fromWhom, Net, Tag, TextButton, Wrong } from './pieces.tsx'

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

  if (made && paid)
    return (
      <Page title="Paid" back="/" mark={<CheckCircle size={26} />} end={<Net />}>
        <p className="wl-say" role="status">
          <span className="wl-news">
            +{brief(paid.amount)} {paid.code} from {fromWhom(paid, called)}
          </span>
        </p>
        <div className="wl-foot">
          <Button onClick={() => go('/')}>Done</Button>
        </div>
      </Page>
    )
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
    return (
      <Page title={`${amount} ${code}`} back={() => setMade(false)} end={<Net />}>
        <p className="wl-say">
          {note.trim() && `${note.trim()} · `}
          {place.friendbot ? 'Only a test wallet can pay this.' : 'Any Stellar wallet can scan this.'}
        </p>
        <Code text={toLink(ask)} name={`Code asking for ${amount} ${code}`} />
        <div className={share ? 'wl-foot wl-both' : 'wl-foot'}>
          <CopyButton text={page} half={share} what="link" />
          {share && (
            <Button quiet onClick={() => void navigator.share({ url: page }).catch(() => undefined)}>
              Share
            </Button>
          )}
        </div>
      </Page>
    )
  }
  return (
    <Page title="Ask for money" back="/receive" end={<Net />}>
      <form
        className="contents"
        onSubmit={(e) => {
          e.preventDefault()
          if (units) setMade(true)
        }}
      >
        <AmountInput value={amount} code={code} onChange={setAmount} />
        {coins.length > 1 && (
          <label className="wl-set mt-4">
            <span className="wl-name">Coin</span>
            <select value={coin} onChange={(e) => setCoin(e.target.value)}>
              {coins.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}
                  {/* Two makers can use the same name. */}
                  {coins.some((x) => x.code === c.code && x.id !== c.id) &&
                    ` · ${short(c.id.split(':')[1] ?? '')}`}
                </option>
              ))}
            </select>
            <ChevronDown size={16} className="flex-none text-soft" />
          </label>
        )}
        <label className="wl-field">
          <Tag on={!!note}>For</Tag>
          <input
            className="w-full outline-none placeholder:text-soft"
            placeholder="What it’s for"
            maxLength={80}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            autoComplete="off"
          />
        </label>
        <div className="wl-foot">
          <Button type="submit" disabled={!units}>
            Make the link
          </Button>
        </div>
      </form>
    </Page>
  )
}

const NO: Record<Extract<Asked, { kind: 'no' }>['why'], [title: string, text: string]> = {
  transaction: [
    'We can’t pay this link',
    'It asks you to sign something another app wrote. Ask for a plain payment link.',
  ],
  'sends-back': [
    'We can’t pay this link',
    'It wants your approval sent to a stranger’s server. Ask for a plain payment link.',
  ],
  network: ['Not a network we know', 'Ask them for a link on Stellar’s main network.'],
  broken: ['This link is broken', 'Ask them for a new one.'],
}

/** A link was opened, pasted or scanned. It's somebody's word, so they read it before it fills anything in. */
export function ArrivedPage({ link }: { link: Asked }) {
  const [, go] = useLocation()
  const { network } = useSaved()
  const close = () => openAsk(undefined)
  if (link.kind === 'no') {
    const [title, text] = NO[link.why]
    return (
      <Page title={title} mark={<AlertCircle size={26} />} asks>
        <p className="wl-say">{text}</p>
        <div className="wl-foot">
          <Button onClick={() => [close(), go('/')]}>Close</Button>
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
  const says = test ? 'This wallet holds real money.' : 'This wallet holds test money.'
  const then = there
    ? `“${there.name}” can pay it.`
    : open === false
      ? 'Stillmine isn’t open for real money yet.'
      : test
        ? 'You need a test wallet to pay it.'
        : 'A real-money one starts empty.'
  return (
    <Page
      title={test ? 'This is for test money' : 'This is for real money'}
      mark={<AlertCircle size={26} />}
      asks
    >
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
              {there ? `Switch to ${there.name}` : test ? 'Add a test wallet' : 'Add a real-money wallet'}
            </Button>
            <TextButton onClick={leave}>Not now</TextButton>
          </>
        ) : (
          <Button onClick={leave}>Close</Button>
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
      <Page title="Don’t pay this" mark={<AlertCircle size={26} />} asks>
        <p className="wl-say">It says it’s from {signed.by}. They don’t confirm it.</p>
        <div className="wl-foot">
          <Button onClick={() => [close(), go('/')]}>Close</Button>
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
  const known =
    called(ask.to) !== plainly(ask.to) || home?.history?.rows.some((r) => isPaid(r) && r.who === ask.to)
  return (
    <Page title={ask.amount ? `Pay ${ask.amount} ${code}?` : `Pay with ${code}?`} back={leave} end={<Net />}>
      <Facts>
        <Fact name="To" whole={ask.to}>
          {called(ask.to)}
        </Fact>
        {/* A link can say it's a refund, or that it's from us. So it's clear whose words these are. */}
        {ask.note && <Fact name="They wrote">{ask.note}</Fact>}
        {ask.memo && <Fact name="Memo">{ask.memo.value}</Fact>}
        {signed && (
          <Fact name="From">{isError ? `${signed.by}, not checked` : real ? signed.by : 'Checking'}</Fact>
        )}
      </Facts>
      <div className="wl-foot">
        {!known && has && !isError && (
          <p className="wl-note !mt-0">You haven’t paid this address lately. Check it with them first.</p>
        )}
        <Wrong>
          {!has
            ? twin
              ? `This is a different ${code} from yours. Ask them for another link.`
              : `You don’t have ${code}. Ask them for a link in another coin.`
            : isError && `Couldn’t reach ${signed?.by}. Don’t pay yet.`}
        </Wrong>
        {!has ? (
          <Button onClick={leave}>Close</Button>
        ) : isError ? (
          <Button busy={isFetching} onClick={() => void refetch()}>
            Try again
          </Button>
        ) : (
          <Button busy={!!signed && !real} onClick={next}>
            Continue
          </Button>
        )}
      </div>
    </Page>
  )
}
