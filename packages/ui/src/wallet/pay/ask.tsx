/** Asking for money: how much, then a link or a code for whoever pays it, and the same page says when they have. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import type { NetworkId } from '@stillmine/core/config'
import { fromUnits, toUnits } from '@stillmine/core/money'
import { type Ask, toLink, toPage } from '@stillmine/core/people/links'
import { cameSince } from '@stillmine/core/read/arrivals'
import { holdings } from '@stillmine/core/read/holdings'
import { shownSince } from '@stillmine/core/read/query'
import type { Row } from '@stillmine/core/read/rows'
import { ltr } from '@stillmine/core/say'
import { parseAmount } from '@stillmine/core/send/check'
import { sendProblem } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { Redirect, useLocation } from 'wouter'
import { useHistoryState } from 'wouter/use-browser-location'
import { useAround } from '../../data.tsx'
import { Check } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { Came } from '../balance.tsx'
import { ownOf, useCalled, useHome, useNews, useSaved, useWallet } from '../bindings.tsx'
import { Code } from '../code.tsx'
import { Coins } from '../drawn.tsx'
import { Title, useBack } from '../frame.tsx'
import { tap } from '../landing.ts'
import { site } from '../link.ts'
import { codeOf, exact, Fact, Facts, fullDate, recordOf, TextButton } from '../pieces.tsx'
import { useStands } from '../protection/own.tsx'
import { Give, Offline } from '../receive.tsx'
import { Scene } from '../scene.tsx'
import { From, WhichCoin } from './from.tsx'
import { useWorth } from './payee.ts'
import { Keys, TypedCoins, useAmount, useKeys } from './typed.tsx'

/** What they ask for. It's kept with the page itself, so Back and a reload find it, however long they were away. */
interface Asked {
  coin: string
  amount: string
  note: string
  /** Whose address is in it, where, and when the link was made. */
  to?: string
  network?: NetworkId
  at?: number
  /** What paid it. Kept once it's seen: newer payments push it out of the history's first page. */
  paid?: Row
  /** The page Back goes to. */
  from?: string
}
const isAsked = (s: unknown): s is Asked => !!s && typeof s === 'object' && 'amount' in s && 'coin' in s
const NOTHING: Asked = { coin: 'native', amount: '', note: '' }

export function AskPage() {
  const { owner, network } = useSaved()
  const { actions } = useWallet()
  const { data: home } = useHome()
  const [, go] = useLocation()
  const state = useStands()
  const worth = useWorth()
  const keys = useKeys()
  const back = useBack('/receive')
  // Somebody can pay the link they just sent while they're back here, changing it.
  const news = useNews()
  const [asked, setAsked] = useState<Asked>(() => {
    const kept: unknown = window.history.state
    return isAsked(kept) ? kept : NOTHING
  })
  const [doing, setDoing] = useState<'coin' | 'note'>()
  const typed = useAmount(asked.amount, (amount) => setAsked((a) => ({ ...a, amount })))
  const list = home ? holdings(home, actions) : []
  const coin = list.find((h) => h.id === asked.coin)
  // One they gave up since can't be received any more, and the same amount of another isn't what they meant.
  if (home && !coin && asked.coin !== 'native') setAsked((a) => ({ ...a, coin: 'native', amount: '' }))
  const code = coin?.code ?? codeOf(asked.coin)
  const units = parseAmount(asked.amount)
  const over = {
    ...{ state, above: asked.note || t`Ask for` },
    says: units && coin ? worth({ kind: 'send', to: owner, amount: `${units}`, coin }) : '',
    chip: news && <Came of={news} />,
  }
  if (doing)
    return (
      <Scene
        {...over}
        step={doing}
        held={<Coins amount={typed.shown || '0'} code={code} />}
        onBack={() => setDoing(undefined)}
      >
        {doing === 'coin' ? (
          <WhichCoin
            of={list}
            now={coin?.id}
            onPick={(picked) => {
              setAsked((a) => (picked === coin?.id ? a : { ...a, coin: picked, amount: '' }))
              setDoing(undefined)
            }}
          />
        ) : (
          <Note
            now={asked.note}
            onDone={(note) => {
              setAsked((a) => ({ ...a, note }))
              setDoing(undefined)
            }}
          />
        )}
      </Scene>
    )
  const make = (e: FormEvent) => {
    e.preventDefault()
    if (!units || !coin) return
    const amount = asked.amount.replace(/\.$/, '')
    const made: Asked = { ...asked, amount, coin: coin.id, to: owner, network, at: Date.now() }
    // Back finds it as it was.
    go('/receive/ask', { replace: true, state: made })
    go('/receive/ask/link', { state: { ...made, from: '/receive/ask' } })
  }
  return (
    <Scene
      {...over}
      step="amount"
      held={<TypedCoins of={typed} keys={keys} code={code} wrong={false} />}
      onBack={back}
    >
      <form onSubmit={make} className="contents">
        <Title className="sr-only">{t`Ask for money`}</Title>
        <From
          coin={coin ?? { id: 'native', code: 'XLM', name: 'Stellar Lumens' }}
          onPick={list.length > 1 ? () => setDoing('coin') : undefined}
        >
          <button type="button" className="wl-pill" onClick={() => setDoing('note')}>
            {asked.note ? t`Edit note` : t`Add note`}
          </button>
        </From>
        <div className="sc-foot">
          {keys && <Keys of={typed} />}
          <Button type="submit" busy={!coin} disabled={!units}>
            {units ? t`Make the link` : sendProblem('no-amount', '').button}
          </Button>
        </div>
      </form>
    </Scene>
  )
}

function Note({ now, onDone }: { now: string; onDone: (note: string) => void }) {
  const [note, setNote] = useState(now)
  return (
    <form
      className="contents"
      onSubmit={(e) => {
        e.preventDefault()
        onDone(note.trim())
      }}
    >
      <Title className="sc-title">{t`What’s it for?`}</Title>
      <p className="sc-say">
        <Trans>They see it before they pay.</Trans>
      </p>
      <label className="wl-field">
        <span className="sr-only">
          <Trans>Note</Trans>
        </span>
        <input
          // biome-ignore lint/a11y/noAutofocus: this page asks one thing
          autoFocus
          className="w-full outline-none placeholder:text-soft"
          placeholder={t`Dinner on Friday`}
          maxLength={80}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          autoComplete="off"
          enterKeyHint="done"
        />
      </label>
      <div className="sc-foot">
        <Button type="submit" disabled={!note.trim()}>{t`Done`}</Button>
        {now && <TextButton onClick={() => onDone('')}>{t`Remove the note`}</TextButton>}
      </div>
    </form>
  )
}

export function AskLinkPage() {
  const { owner, network } = useSaved()
  const kept: unknown = useHistoryState()
  // Opened by its address, or with another wallet since: the link would be for somebody else's.
  if (!isAsked(kept) || kept.to !== owner || kept.network !== network || !parseAmount(kept.amount))
    return <Redirect to="/receive/ask" replace />
  return <Made of={kept} />
}

/** Every payment since the link was made, however many there were. */
function useCameSince(at: number, enough: boolean): Row[] {
  const { owner, network, guard } = useSaved()
  const { actions } = useWallet()
  const { data: home } = useHome()
  const { rows = [], more } = home?.history ?? {}
  const last = rows.at(-1)
  const { data: older = [] } = useQuery({
    queryKey: [network, owner, 'since', at],
    queryFn: ({ signal }) => shownSince(network, owner, at, signal),
    // Home's page of the history goes back far enough for nearly everyone.
    enabled: !enough && !!more && !!last && (last.landed ?? last.at) > at,
    ...{ staleTime: Number.POSITIVE_INFINITY, gcTime: 0, refetchInterval: false, meta: { passing: true } },
  })
  const has = new Set(rows.map((r) => r.hash))
  return cameSince([...rows, ...older.filter((r) => !has.has(r.hash))], at, ownOf(actions, guard))
}

function Made({ of: asked }: { of: Asked }) {
  const { owner, network, place } = useSaved()
  const { online } = useAround()
  const [, go] = useLocation()
  const state = useStands()
  const worth = useWorth()
  const back = useBack('/receive/ask')
  const { coin, amount, note } = asked
  const code = codeOf(coin)
  const units = parseAmount(amount) ?? 0n
  const came = useCameSince(asked.at ?? 0, !!asked.paid).filter((r) => r.coin?.id === coin)
  /** Exactly what they asked for. Another amount can be somebody else, paying for something else. */
  const paid = asked.paid ?? came.findLast((r) => toUnits(r.amount ?? '0') === units)
  const was = useRef(!!paid)
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when it's paid
  useEffect(() => {
    if (!paid || asked.paid) return
    if (!was.current) tap()
    go('/receive/ask/link', { replace: true, state: { ...asked, paid } })
  }, [paid?.hash, asked.paid])
  const again = () =>
    go('/receive/ask/link', { replace: true, state: { ...asked, paid: undefined, at: Date.now() } })
  if (paid) return <Paid by={paid} {...{ note, again }} />

  const ask: Ask = { to: owner, coin, amount, network, ...(note && { note }) }
  return (
    <Scene
      {...{ state }}
      step="link"
      above={note || t`Ask for`}
      held={<Coins amount={exact(units)} code={code} />}
      says={worth({ kind: 'send', to: owner, amount: `${units}`, coin: { id: coin, code } })}
      chip={
        came[0] ? (
          // Not in one piece, or another amount. It's theirs, and what matters is how much there is by now.
          <Came
            of={{
              ...{ code, hashes: came.map((r) => r.hash), from: came[0].who ?? '' },
              amount: fromUnits(came.reduce((sum, r) => sum + toUnits(r.amount ?? '0'), 0n)),
            }}
          />
        ) : online ? undefined : (
          <Offline />
        )
      }
      onBack={back}
    >
      <Title className="sc-title">{t`Show this code`}</Title>
      <p className="sc-say">
        {place.friendbot
          ? t`Or send the link. Only a Testnet wallet can pay it.`
          : t`Or send the link. Any Stellar wallet can pay it.`}
      </p>
      <Code text={toLink(ask)} name={t`Code asking for ${ltr(`${exact(units)}\u00a0${code}`)}`} />
      <div className="sc-foot">
        <Give text={toPage(site, ask)} link />
      </div>
    </Scene>
  )
}

function Paid({ by: r, note, again }: { by: Row; note: string; again: () => void }) {
  const { network } = useSaved()
  const [, go] = useLocation()
  const state = useStands()
  const who = useCalled()(r.who ?? '')
  const amount = exact(toUnits(r.amount ?? '0'))
  const code = r.coin?.code ?? ''
  return (
    <Scene
      {...{ state }}
      step="paid"
      above={t`${who} paid you`}
      held={<Coins amount={amount} code={code} />}
      chip={
        <span className="sc-chip sc-comes">
          <Check size={18} />
          {t`Arrived`}
        </span>
      }
    >
      <Title className="sr-only">{t`${who} paid you ${ltr(`${amount}\u00a0${code}`)}`}</Title>
      <Facts>
        <Fact name={t`When`}>{fullDate(r.at)}</Fact>
        {note && <Fact name={t`Your note`}>{note}</Fact>}
      </Facts>
      <div className="sc-foot">
        <div className="sc-two">
          <Button quiet onClick={again}>{t`Ask again`}</Button>
          <Button onClick={() => go('/')}>{t`Done`}</Button>
        </div>
        <a
          href={recordOf(network, r.hash)}
          target="_blank"
          rel="noreferrer"
          className="wl-text grid place-items-center"
        >
          <Trans>See the public record</Trans>
        </a>
      </div>
    </Scene>
  )
}
