/**
 * Getting paid, in the drawer over whatever they were doing: their code, an amount to ask for, and the one who paid. It's
 * all one view, so the code only shrinks and grows. The phone's app has pages of its own, under the same name.
 */
import { t } from '@lingui/core/macro'
import { FIRST_COINS } from '@stillmine/core/config'
import { fromUnits, toUnits } from '@stillmine/core/money'
import { type Ask, toPage } from '@stillmine/core/people/links'
import type { Arrival } from '@stillmine/core/read/arrivals'
import { holdings } from '@stillmine/core/read/holdings'
import { listed, ltr } from '@stillmine/core/say'
import { parseAmount } from '@stillmine/core/send/check'
import { sendProblem, short } from '@stillmine/core/words'
import { type CSSProperties, type FormEvent, useEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useHistoryState } from 'wouter/use-browser-location'
import { useAround } from '../../data.tsx'
import { Caret } from '../../icons/bold.tsx'
import { Tick, Turn } from '../../icons/bold-more.tsx'
import { ArrowDown, Copy, WifiOff } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { way } from '../above.ts'
import { useCalled, useHome, useMoney, useNews, useSaved, useWallet } from '../bindings.tsx'
import { useCash } from '../cash.ts'
import { useWide } from '../frame.tsx'
import { tap } from '../landing.ts'
import { site } from '../link.ts'
import { Keys } from '../pay/keys.tsx'
import { TypedInput, useKeys } from '../pay/typed.tsx'
import { brief, CopyButton, codeOf, exact, fromWhom, Logo, TextButton, Whole } from '../pieces.tsx'
import { Coins } from '../send/choose.tsx'
import { inHand, Share } from '../send/share.tsx'
import type { Shown } from '../sheet.tsx'
import { Foot } from '../swap/deal.tsx'
import { Coin, fit } from '../swap/note.tsx'
import { type Asked, inCode, isAsked, NOTE, NOTHING, useCameSince } from './asked.ts'
import { Medal } from './medal.tsx'
import './paid.css'

/** Never a page here: it opens over the one they're on. */
export const GetPaidPage = (_: { step?: string | undefined }) => null

type Step = 'code' | 'ask' | 'link'

export function useGetting(at: string, onClose: () => void): Shown | undefined {
  const { owner, network } = useSaved()
  const { actions } = useWallet()
  const { data: home } = useHome()
  const [, go] = useLocation()
  const kept: unknown = useHistoryState()
  const called = useCalled()
  const step: Step | undefined = at.startsWith('/receive')
    ? at.endsWith('/link')
      ? 'link'
      : at.endsWith('/ask')
        ? 'ask'
        : 'code'
    : undefined
  const [asked, setAsked] = useState<Asked>(() => (isAsked(kept) ? kept : NOTHING))
  const [doing, setDoing] = useState<'coin' | 'note'>()
  const news = useNews()
  /** They've read it, and want their code again. */
  const [read, setRead] = useState(news)
  const fresh = step === 'code' && news !== read ? news : undefined
  const [was, setWas] = useState(step)
  if (was !== step) {
    setWas(step)
    setRead(news)
    setDoing(undefined)
    // Going back from a request finds it as it was, a coin's page asks for that coin, and one that's closed is over.
    if (!step) setAsked(NOTHING)
    else if ((!was || step === 'ask') && isAsked(kept)) setAsked(kept)
  }
  /** Opened by its address, or with another wallet since: the link would be for somebody else's. */
  const made =
    isAsked(kept) && kept.to === owner && kept.network === network && parseAmount(kept.amount)
      ? kept
      : undefined
  const list = home ? holdings(home, actions) : []
  const coin = list.find((h) => h.id === asked.coin)
  // One they gave up since can't be received any more, and the same amount of another isn't what they meant.
  if (home?.opened && !coin && asked.coin !== 'native')
    setAsked((a) => ({ ...a, coin: 'native', amount: '' }))

  const to = (next: Step, more?: object) =>
    go(next === 'code' ? '/receive' : next === 'ask' ? '/receive/ask' : '/receive/ask/link', {
      replace: true,
      state: { ...more, ...way() },
    })
  // Nothing but XLM can arrive before the address is open, and then there's nothing to ask for either.
  const lost =
    step === 'link' && !made ? 'ask' : step === 'ask' && home?.opened === false ? 'code' : undefined
  // biome-ignore lint/correctness/useExhaustiveDependencies: `to` is made anew each time
  useEffect(() => {
    if (lost) to(lost)
  }, [lost])
  if (!step) return undefined

  if (step === 'ask' && doing === 'coin')
    return {
      ...{ name: t`Which coin?`, view: doing, onBack: () => setDoing(undefined) },
      children: (
        <Coins
          all
          of={list}
          now={coin?.id}
          onPick={(picked) => {
            setAsked((a) => (picked === a.coin ? a : { ...a, coin: picked, amount: '' }))
            setDoing(undefined)
          }}
          onOther={() =>
            go('/protection/coin', {
              replace: true,
              state: { ask: asked, ...way() },
            })
          }
        />
      ),
    }
  if (step === 'ask' && doing === 'note')
    return {
      ...{ name: t`What’s it for?`, view: doing, onBack: () => setDoing(undefined) },
      children: (
        <NoteForm
          now={asked.note}
          onDone={(note) => {
            setAsked((a) => ({ ...a, note }))
            setDoing(undefined)
          }}
        />
      ),
    }
  const paid = step === 'link' && made?.paid
  const whom = (step === 'link' ? made : asked)?.who
  const { from } = way()
  return {
    ...{
      name:
        paid || fresh
          ? t`Arrived`
          : step === 'code'
            ? t`Get paid`
            : whom
              ? t`Ask ${called(whom)}`
              : t`Ask for money`,
      view: 'code',
    },
    // Whoever they ask was in the drawer before this.
    ...(step === 'ask' && { onBack: () => (whom && from ? window.history.back() : to('code')) }),
    ...(step === 'link' && !paid && { onBack: () => to('ask', { ...made, at: undefined }) }),
    children: (
      <Getting
        {...{ step, asked, made, fresh, onClose, onAsked: setAsked, onDo: setDoing }}
        onRead={() => setRead(news)}
        onStep={to}
        onMake={(amount) =>
          to('link', { ...asked, amount, to: owner, network, at: Date.now(), paid: undefined })
        }
      />
    ),
  }
}

/** Money that came, whichever way we heard of it. */
interface In {
  hash: string
  coin: string
  code: string
  amount: string
  /** Nobody we can show: several at once, or somebody on another network. */
  by?: string | undefined
  says: string
}

function Getting({
  step,
  asked,
  made,
  fresh,
  onRead,
  onAsked,
  onDo,
  onStep,
  onMake,
  onClose,
}: {
  step: Step
  /** What they're asking for, while they type it. */
  asked: Asked
  /** The request that's out. */
  made?: Asked | undefined
  /** What came while their code was up. */
  fresh?: Arrival | undefined
  onRead: () => void
  onAsked: (change: (a: Asked) => Asked) => void
  onDo: (what: 'coin' | 'note') => void
  onStep: (step: Step, more?: object) => void
  onMake: (amount: string) => void
  onClose: () => void
}) {
  const { owner, network, name } = useSaved()
  const receiptOf = useReceiptOf()
  const called = useCalled()
  const request = step === 'link' ? made : undefined

  const came = useCameSince(request?.at ?? Number.POSITIVE_INFINITY, !request || !!request.paid).filter(
    (r) => r.coin?.id === request?.coin,
  )
  const units = parseAmount((request ?? asked).amount) ?? 0n
  /** Exactly what they asked for. Another amount can be somebody else, paying for something else. */
  const paid = request && (request.paid ?? came.findLast((r) => toUnits(r.amount ?? '0') === units))
  const was = useRef(!!paid)
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when it's paid
  useEffect(() => {
    if (!paid || !request || request.paid) return
    if (!was.current) tap()
    onStep('link', { ...request, paid })
  }, [paid?.hash, request?.paid])

  const who = called((paid ? paid.who : fresh?.from) ?? '')
  const arrived: In | undefined = paid
    ? {
        ...{ hash: paid.hash, coin: request.coin, code: codeOf(request.coin), amount: paid.amount ?? '0' },
        ...{ by: paid.who, says: t`${who} paid you` },
      }
    : fresh
      ? landed(fresh, called)
      : undefined

  const now = request ?? asked
  const ask: Ask | undefined =
    step !== 'code' && units > 0n
      ? { to: owner, coin: now.coin, amount: fromUnits(units), network, ...(now.note && { note: now.note }) }
      : undefined
  const sum = ltr(`${exact(units)}\u00a0${codeOf(now.coin)}`)
  const by = arrived?.by
  return (
    <div className="ck gp" data-step={arrived ? 'paid' : step}>
      <Medal
        of={owner}
        name={name}
        text={ask ? inCode(ask) : owner}
        says={ask ? t`Code asking for ${sum}` : t`Code for your address`}
        is={arrived ? 'paid' : step === 'ask' ? 'small' : step === 'link' ? 'asks' : 'code'}
        by={by ? { of: by, name: called(by) === short(by) ? undefined : called(by) } : undefined}
      >
        {arrived && <Coin of={{ coin: arrived.coin, at: 'stellar' }} size={132} />}
      </Medal>
      {arrived ? (
        <It
          of={arrived}
          note={paid ? request.note : ''}
          again={paid ? t`Ask again` : t`Show my code`}
          onAgain={() => {
            if (paid) onStep('link', { ...request, paid: undefined, at: Date.now() })
            else onRead()
          }}
          onClose={onClose}
          onReceipt={receiptOf(arrived)}
        />
      ) : step === 'ask' ? (
        <Asking {...{ asked, units, onAsked, onDo, onMake }} />
      ) : request && ask ? (
        <Request ask={ask} sum={sum} units={units} came={came} />
      ) : (
        <Mine onAsk={() => onStep('ask')} />
      )}
    </div>
  )
}

/** Their address, short. Pressing it copies all of it. */
function Mine({ onAsk }: { onAsk: () => void }) {
  const { owner, network, name } = useSaved()
  const { data } = useHome()
  const { online } = useAround()
  const wide = useWide()
  const [, go] = useLocation()
  const [copied, setCopied] = useState(false)
  /** It can't be copied here, so all of it is there to be selected. */
  const [all, setAll] = useState(false)
  useEffect(() => {
    if (!copied) return
    const id = setTimeout(() => setCopied(false), 2_000)
    return () => clearTimeout(id)
  }, [copied])
  // Anything the address hasn't added is refused by Stellar, so only what it holds is promised.
  const ids = data?.opened ? data.coins.map((c) => c.id) : FIRST_COINS[network]
  return (
    <>
      <div className="gp-who">
        <b>{name}</b>
        {all ? (
          <p>
            <Whole of={owner} />
          </p>
        ) : (
          <button
            type="button"
            aria-label={copied ? t`Copied` : t`Copy address`}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(owner)
                setCopied(true)
              } catch {
                setAll(true)
              }
            }}
          >
            <bdi>{short(owner)}</bdi>
            {copied ? <Tick size={16} /> : <Copy size={16} />}
          </button>
        )}
      </div>
      {/* An exchange always asks for a memo, and somebody without one doesn't dare to go on. */}
      <p className="gp-takes">
        <span aria-hidden="true">
          {ids
            .filter((c, i) => ids.findIndex((d) => codeOf(d) === codeOf(c)) === i)
            .slice(0, 3)
            .map((coin) => (
              <Logo key={coin} id={coin} code={codeOf(coin)} />
            ))}
        </span>
        {ids.length > 4
          ? t`Only coins you’ve added, on Stellar. No memo needed.`
          : t`Only ${listed([...new Set(ids.map(codeOf))])}, on Stellar. No memo needed.`}
      </p>
      {!online && <Offline />}
      <Foot>
        <Hand text={owner} onRefused={() => setAll(true)} />
        {/* Its place is kept while that's being read, so nothing jumps when it comes. */}
        {(data?.opened !== false || wide) && (
          <div className="pp-more">
            {data?.opened !== false && (
              <span className={data ? 'contents' : 'invisible contents'}>
                <TextButton onClick={onAsk}>{t`Ask for an amount`}</TextButton>
              </span>
            )}
            {/* On a phone it's one of Home's round buttons. */}
            {wide && (
              <TextButton onClick={() => go('/add', { replace: true, state: way() })}>
                {t`Add money from elsewhere`}
              </TextButton>
            )}
          </div>
        )}
      </Foot>
    </>
  )
}

/** The code still works, but nothing here can tell them when they're paid. */
const Offline = () => (
  <p className="gp-says" role="status">
    <WifiOff size={18} />
    {t`You’re offline. This still works.`}
  </p>
)

/** What they hand over. A finger shares it, and at a keyboard it's pasted, or saved as a picture. */
function Hand({ text, ask, onRefused }: { text: string; ask?: Ask | undefined; onRefused?: () => void }) {
  const { owner, name, network } = useSaved()
  const [can, setCan] = useState('share' in navigator && inHand())
  const link = !!ask
  const share = async () => {
    try {
      await navigator.share(link ? { url: text } : { text })
    } catch (e) {
      // Closing the menu isn't a mistake, so it says nothing. A browser that won't share leaves them copying.
      if ((e as Error).name !== 'AbortError') setCan(false)
    }
  }
  const picture = (plain: boolean) => (
    <Share
      key={text}
      {...{ plain, text }}
      name="stillmine-code"
      draw={async () => (await import('./picture.ts')).cardOf({ owner, name, network, ask })}
    />
  )
  return (
    <>
      <div className="sc-two">
        <CopyButton {...{ text, link }} {...(onRefused && { onRefused })} half quiet={can} />
        {can ? <Button onClick={() => void share()}>{t`Share`}</Button> : picture(false)}
      </div>
      {can && link && <div className="pp-more">{picture(true)}</div>}
    </>
  )
}

/** The number is typed as on the note they pay with. */
function Asking({
  asked,
  units,
  onAsked,
  onDo,
  onMake,
}: {
  asked: Asked
  units: bigint
  onAsked: (change: (a: Asked) => Asked) => void
  onDo: (what: 'coin' | 'note') => void
  onMake: (amount: string) => void
}) {
  const { data: home } = useHome()
  const { money } = useMoney()
  const keys = useKeys()
  const code = codeOf(asked.coin)
  const usd = home?.prices[asked.coin]?.usd
  const cash = useCash({
    ...{ amount: asked.amount, usd },
    write: (amount) => onAsked((a) => ({ ...a, amount })),
  })
  const { typed, each } = cash
  const make = (e: FormEvent) => {
    e.preventDefault()
    if (units) onMake(fromUnits(units))
  }
  const worth = cash.sign
    ? ltr(`${exact(units)}\u00a0${code}`)
    : usd !== undefined && money(Number(fromUnits(units)) * usd)
  return (
    <form className="contents" onSubmit={make}>
      {/* biome-ignore lint/a11y/noLabelWithoutControl: the input is inside it */}
      <label className="sw-amount py-amount">
        <span style={fit((typed.shown.length || 1) + (cash.sign ? 0.9 : 0) + 0.3)} dir="ltr">
          {cash.sign && <i aria-hidden="true">{cash.sign}</i>}
          <span className="py-typed">
            <span aria-hidden="true">{typed.shown || '0'}</span>
            <TypedInput of={typed} code={cash.sign ? cash.money : code} wrong={false} {...{ keys }} />
          </span>
        </span>
      </label>
      <div className="py-parts">
        {each && typed.value && (
          <button
            type="button"
            className="sw-worth"
            aria-label={t`Type it in ${cash.sign ? code : cash.money}`}
            onClick={() => cash.turn(units)}
          >
            {worth}
            <Turn size={13} />
          </button>
        )}
      </div>
      <div className="py-foot">
        <button
          type="button"
          className="sw-pick"
          aria-label={t`Ask for ${code}. Change it`}
          onClick={() => onDo('coin')}
        >
          <Coin of={{ coin: asked.coin, at: 'stellar' }} size={36} />
          <span>
            <b>{code}</b>
          </span>
          <Caret size={14} />
        </button>
        <button type="button" className="sw-pill" onClick={() => onDo('note')}>
          {asked.note ? <span className="py-memo">{asked.note}</span> : t`What’s it for?`}
        </button>
      </div>
      {keys && <Keys of={typed} />}
      <Foot>
        <Button type="submit" busy={!home} disabled={!units}>
          {units ? t`Make the link` : sendProblem('no-amount', '').button}
        </Button>
      </Foot>
    </form>
  )
}

function NoteForm({ now, onDone }: { now: string; onDone: (note: string) => void }) {
  const [note, setNote] = useState(now)
  return (
    <form
      className="wh"
      onSubmit={(e) => {
        e.preventDefault()
        onDone(note.trim())
      }}
    >
      <p className="ck-says">{t`They see it before they pay.`}</p>
      <div className="wh-field">
        <input
          // biome-ignore lint/a11y/noAutofocus: this drawer asks one thing
          autoFocus
          placeholder={t`Dinner on Friday`}
          aria-label={t`What’s it for?`}
          maxLength={NOTE}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          autoComplete="off"
          enterKeyHint="done"
        />
      </div>
      <Foot>
        <Button type="submit" disabled={!note.trim() && !now}>
          {t`Done`}
        </Button>
      </Foot>
    </form>
  )
}

/** It's out: shown to somebody beside them, or sent to somebody who isn't. */
function Request({
  ask,
  sum,
  units,
  came,
}: {
  ask: Ask
  sum: string
  units: bigint
  came: ReturnType<typeof useCameSince>
}) {
  const { place } = useSaved()
  const { online } = useAround()
  const { data: home } = useHome()
  const { money } = useMoney()
  const called = useCalled()
  const coin = ask.coin ?? 'native'
  const usd = home?.prices[coin]?.usd
  const code = codeOf(coin)
  // Not in one piece, or another amount. It's theirs, and what matters is how much there is by now.
  const part = came.reduce((all, r) => all + toUnits(r.amount ?? '0'), 0n)
  return (
    <>
      <Sum of={sum} />
      <p className="py-worth">{usd !== undefined && money(Number(fromUnits(units)) * usd)}</p>
      {ask.note && <p className="gp-note">{ask.note}</p>}
      {part > 0n ? (
        <p className="gp-says" role="alert">
          <ArrowDown size={18} />
          {t`${ltr(`+${brief(fromUnits(part))} ${code}`)} from ${fromWhom(
            { hashes: came.map((r) => r.hash), from: came[0]?.who ?? '' },
            called,
          )}`}
        </p>
      ) : online ? (
        <p className="gp-says">
          {place.friendbot ? t`Only a Testnet wallet can pay it.` : t`Any Stellar wallet can pay it.`}
        </p>
      ) : (
        <Offline />
      )}
      <Foot>
        <Hand text={toPage(site, ask)} ask={ask} />
      </Foot>
    </>
  )
}

const Sum = ({ of }: { of: string }) => (
  <p className="lk-sum" style={{ '--n': of.length } as CSSProperties}>
    {of}
  </p>
)

const landed = (a: Arrival, called: ReturnType<typeof useCalled>): In => {
  const one = a.hashes.length === 1 && !a.across
  const who = called(a.from)
  return {
    ...{ hash: a.hashes[0] ?? '', coin: a.coin, code: a.code, amount: a.amount },
    ...{ by: one ? a.from : undefined, says: one ? t`${who} paid you` : t`From ${fromWhom(a, called)}` },
  }
}
/** Nothing, until Stellar's public record has it too. */
function useReceiptOf() {
  const { id } = useSaved()
  const { data: home } = useHome()
  const [, go] = useLocation()
  return (a: In) => {
    const row = home?.history?.rows.find((r) => r.hash === a.hash && r.coin?.id === a.coin)
    if (!row) return undefined
    return () =>
      go(`/activity/${encodeURIComponent(row.id)}`, { replace: true, state: { row, of: id, ...way() } })
  }
}

/** The same moment, when they were adding money and not showing their code. */
export function Landed({
  of: a,
  free,
  again,
  onAgain,
  onClose,
}: {
  of?: Arrival | undefined
  /** How many free coins they asked for and got. The balance knows it before the record does. */
  free?: string | undefined
  again: string
  onAgain: () => void
  onClose: () => void
}) {
  const { owner, name } = useSaved()
  const called = useCalled()
  const receiptOf = useReceiptOf()
  const it = a && landed(a, called)
  const now: In | undefined = free
    ? { hash: it?.hash ?? '', coin: 'native', code: 'XLM', amount: free, says: t`Free Testnet coins` }
    : it
  if (!now) return null
  const by = now.by
  return (
    <div className="ck gp" data-step="paid">
      <Medal
        {...{ of: owner, name, text: owner }}
        is="paid"
        says={t`Code for your address`}
        by={by ? { of: by, name: called(by) === short(by) ? undefined : called(by) } : undefined}
      >
        <Coin of={{ coin: now.coin, at: 'stellar' }} size={132} />
      </Medal>
      <It of={now} note="" onReceipt={receiptOf(now)} {...{ again, onAgain, onClose }} />
    </div>
  )
}

/** It's there, and Stellar says so. */
function It({
  of: a,
  note,
  again,
  onAgain,
  onReceipt,
  onClose,
}: {
  of: In
  note: string
  again: string
  onAgain: () => void
  onReceipt?: (() => void) | undefined
  onClose: () => void
}) {
  return (
    <div className="contents" role="status">
      <p className="gp-came">{a.says}</p>
      <Sum of={ltr(`+${exact(toUnits(a.amount))}\u00a0${a.code}`)} />
      {note && <p className="gp-note">{note}</p>}
      <Foot>
        <div className="sc-two">
          <Button quiet onClick={onAgain}>
            {again}
          </Button>
          <Button onClick={onClose}>{t`Done`}</Button>
        </div>
        <div className="pp-more">
          {/* Its place is kept, so nothing moves when the record has it. */}
          <span className={onReceipt ? 'contents' : 'invisible contents'}>
            <TextButton onClick={() => onReceipt?.()}>{t`See the receipt`}</TextButton>
          </span>
        </div>
      </Foot>
    </div>
  )
}
