/** Each choice that needs more than its row: the lists, a server of their own, and taking the wallet off this device. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { isRunning } from '@stillmine/core/flow'
import { CURRENCIES, type Currency, inNetwork, type Prefs, showMoney } from '@stillmine/core/prefs'
import { plain } from '@stillmine/core/read/find'
import { capital, deviceLanguage, LANGUAGES, type Language, locale, ltr } from '@stillmine/core/say'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { Search } from '../../icons/bold.tsx'
import { Close, Tick } from '../../icons/bold-more.tsx'
import { setLanguage } from '../../language.tsx'
import { Button } from '../../parts.tsx'
import { useBalance } from '../balance.tsx'
import { useAroundWallet, useHide, useHome, useRates, useSaved, useWallet } from '../bindings.tsx'
import { Flag } from '../flag.tsx'
import { useFollow, useOpen } from '../frame.tsx'
import { markOf, useSorted } from '../items.ts'
import { brief, itemName, Logo } from '../pieces.tsx'
import { offline, TextButton, Thumb, Wrong } from '../pieces-more.tsx'
import { Portrait } from '../send/portrait.tsx'
import { Foot } from '../swap/deal.tsx'
import type { Setting } from './drawer.tsx'
import { Messages } from './messages.tsx'
import { useOwnServer } from './server.ts'
import './settings.css'

type Way = { onClose: () => void }
export default function Inside({ of, onClose }: { of: Setting } & Way) {
  const Of = {
    currency: Money,
    language: Tongue,
    hidden: OnHome,
    messages: Messages,
    network: Server,
    remove: Remove,
  }[of]
  return <Of onClose={onClose} />
}

const typing = { autoComplete: 'off', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false } as const

/** One of a list. The one that's used now has a tick. */
const One = ({
  mark,
  name,
  under,
  end,
  now,
  onPick,
}: {
  mark?: ReactNode
  name: ReactNode
  under?: string | undefined
  end?: ReactNode
  now: boolean
  onPick: () => void
}) => (
  <li>
    <button type="button" className="pk-row" aria-pressed={now} onClick={onPick}>
      {mark}
      <span className="pk-what">
        <b>{name}</b>
        {under && <small>{under}</small>}
      </span>
      {end}
      <span className="st-tick">{now && <Tick size={20} />}</span>
    </button>
  </li>
)

/** What a currency is written with, so typing its sign finds it. The same one in every language. */
const signOf = (c: Currency) =>
  new Intl.NumberFormat('en', { style: 'currency', currency: c, currencyDisplay: 'narrowSymbol' })
    .formatToParts(0)
    .find((p) => p.type === 'currency')?.value ?? c
const inWords = (type: 'currency' | 'language', code: string) =>
  capital(new Intl.DisplayNames(locale(), { type }).of(code) ?? code)

/** At the end of each: all they have, in that money. */
function Money({ onClose }: Way) {
  const { wallet } = useAroundWallet()
  const { currency } = useWallet().prefs
  const { data: home } = useHome()
  const { total } = useBalance(home, false)
  const rates = useRates()
  const hide = useHide()
  const [text, setText] = useState('')
  const field = useRef<HTMLInputElement>(null)
  // A phone's keyboard would cover half the list, so only a computer starts in the field.
  useEffect(() => {
    if (matchMedia('(hover: hover)').matches) field.current?.focus()
  }, [])
  /** The one they had comes first, and stays there while they choose. */
  const [first] = useState(currency)
  const typed = plain(text.trim())
  const found = [first, ...CURRENCIES.filter((c) => c !== first)].filter((c) =>
    [c, inWords('currency', c), signOf(c)].some((x) => plain(x).includes(typed)),
  )
  const all = (c: Currency) =>
    total === undefined
      ? undefined
      : ltr(hide(showMoney(total, c, rates, locale()).replace(/[\u200e\u200f\u061c]/g, '')))
  return (
    <div className="pk">
      <label className="pk-find">
        <Search size={20} />
        <input
          {...typing}
          ref={field}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t`Search`}
          aria-label={t`Search`}
          enterKeyHint="search"
        />
        {text && (
          <button type="button" aria-label={t`Clear`} onClick={() => [setText(''), field.current?.focus()]}>
            <Close size={16} />
          </button>
        )}
      </label>
      <div className="pk-list">
        <ul>
          {found.map((c) => {
            const rate = c === 'USD' || rates?.of[c]
            return (
              <One
                key={c}
                mark={<Flag of={c} />}
                name={c}
                under={rates && !rate ? t`No rate, so dollars` : inWords('currency', c)}
                end={rate && <span className="pk-has">{all(c)}</span>}
                now={c === currency}
                onPick={() => {
                  void wallet.prefer({ currency: c })
                  onClose()
                }}
              />
            )
          })}
        </ul>
        {!found.length && <p className="pk-none">{t`We don’t have that one.`}</p>}
        {rates && !typed && (
          <p className="st-small">
            <Trans>
              Exchange rates: {rates.by}, {rates.day}.
            </Trans>
          </p>
        )}
      </div>
    </div>
  )
}

/** Each in its own words, so whoever is lost in this one finds theirs. */
function Tongue({ onClose }: Way) {
  const { wallet } = useAroundWallet()
  const { language } = useWallet().prefs
  const [busy, setBusy] = useState<Prefs['language']>()
  const [lost, setLost] = useState(false)
  const pick = async (l: Prefs['language']) => {
    setBusy(l)
    setLost(false)
    try {
      await setLanguage(l)
      await wallet.prefer({ language: l })
      onClose()
    } catch {
      setLost(true)
    }
    setBusy(undefined)
  }
  const one = (l: Prefs['language'], name: string, under: string) => (
    <One
      key={l}
      mark={<Flag of={l === 'device' ? deviceLanguage() : l} />}
      name={name}
      under={under}
      end={busy === l && <i className="st-busy" />}
      now={!busy && l === language}
      onPick={() => void pick(l)}
    />
  )
  return (
    <div className="st-list">
      <ul>
        {one('device', t`Like this device`, LANGUAGES[deviceLanguage()].name)}
        {(Object.keys(LANGUAGES) as Language[]).map((l) => one(l, LANGUAGES[l].name, inWords('language', l)))}
      </ul>
      <Wrong>{lost && t`Couldn’t load that language.`}</Wrong>
    </div>
  )
}

/** Everything they hold, with a switch each. Nothing leaves the list while it's open, so a slip is put right at once. */
function OnHome(_: Way) {
  const { wallet } = useAroundWallet()
  const { network } = useSaved()
  const { prefs } = useWallet()
  const { data: home } = useHome()
  const { data, stranger } = useSorted()
  const hide = useHide()
  const [was] = useState(prefs.hiddenItems)
  const turn = (list: 'hiddenCoins' | 'hiddenItems', mark: string) =>
    void wallet.prefer((p) => ({
      [list]: p[list].includes(mark) ? p[list].filter((x) => x !== mark) : [...p[list], mark],
    }))
  const items = data?.items.filter((i) => !stranger(i) || was.includes(markOf(network, i))) ?? []
  const row = (
    key: string,
    mark: ReactNode,
    name: string,
    under: string,
    on?: boolean,
    press?: () => void,
  ) => (
    <li key={key}>
      {press ? (
        <button type="button" role="switch" className="pk-row" aria-checked={on} onClick={press}>
          {mark}
          <span className="pk-what">
            <b>{name}</b>
            <small>{under}</small>
          </span>
          <i className="sc-toggle" />
        </button>
      ) : (
        <div className="pk-row">
          {mark}
          <span className="pk-what">
            <b>{name}</b>
            <small>{under}</small>
          </span>
        </div>
      )}
    </li>
  )
  return (
    <div className="st-list">
      <ul>
        {home?.coins.map((c) => {
          const mark = inNetwork(network, c.id)
          const logo = <Logo key={c.id} id={c.id} code={c.code} />
          return c.id === 'native'
            ? row(c.id, logo, c.code, t`Always there. It pays Stellar’s fees.`)
            : row(c.id, logo, c.code, ltr(hide(brief(c.amount))), !prefs.hiddenCoins.includes(mark), () =>
                turn('hiddenCoins', mark),
              )
        })}
        {items.map((i) => {
          const mark = markOf(network, i)
          // A stranger's picture and words stay unseen until it's opened.
          const unseen = stranger(i)
          return row(
            mark,
            <Thumb item={unseen ? { ...i, name: undefined, picture: false } : i} />,
            unseen ? t`Unknown collectible` : itemName(i),
            t`Collectible`,
            !prefs.hiddenItems.includes(mark),
            () => turn('hiddenItems', mark),
          )
        })}
      </ul>
    </div>
  )
}

function Server({ onClose }: Way) {
  const { online } = useAround()
  const { typed, type, own, check, ours, busy, problem } = useOwnServer(onClose)
  if (own)
    return (
      <div className="ck">
        <div className="wh-field st-host">
          <b dir="ltr">{new URL(own.horizon).host}</b>
          <Tick size={20} />
        </div>
        <p className="wh-says">{t`Stellar’s public servers still check payments.`}</p>
        <Foot>
          <Button quiet onClick={() => void ours().then(onClose)}>{t`Go back to ours`}</Button>
        </Foot>
      </div>
    )
  const field = (name: keyof typeof typed, says: string) => (
    <label className="wh-field st-server">
      <span>{says}</span>
      <input
        {...typing}
        type="url"
        dir="ltr"
        placeholder="https://"
        aria-label={t`${says} server`}
        value={typed[name]}
        onChange={(e) => type(name, e.target.value)}
      />
    </label>
  )
  return (
    <form
      className="ck"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void check()
      }}
    >
      <div className="grid gap-2">
        {field('horizon', 'Horizon')}
        {field('rpc', 'RPC')}
      </div>
      <p className="wh-says">{t`Only use a server you trust.`}</p>
      <Foot wrong={online ? problem : offline()}>
        <Button type="submit" {...{ busy }} disabled={!online || !typed.horizon || !typed.rpc}>
          {t`Use these`}
        </Button>
      </Foot>
    </form>
  )
}

/** Nothing is lost by this, so it isn't red: it says what stays, and what opens it again. */
function Remove(_: Way) {
  const { wallet } = useAroundWallet()
  const { wallet: saved, actions, change, sites } = useWallet()
  const { name, owner } = useSaved()
  const [, go] = useLocation()
  const open = useOpen()
  const follow = useFollow()
  const running = actions.find(isRunning)
  // This device holds what closes the address again, in case our server can't.
  const visit = !!sites?.visit || (!!sites?.yes && !(sites.yes.end || sites.yes.no || sites.yes.stopped))
  const theirs = actions.some((a) => a.state === 'halfway' && a.stuck) || !!change?.stopped
  const words = saved?.words === 'saved'
  const forget = () => {
    go('/', { replace: true })
    void wallet.forgetWallet()
  }
  const page = (says: string, foot: ReactNode) => (
    <div className="ck st-last">
      <Portrait of={owner} name={name} size={96} />
      <p>{says}</p>
      <Foot>{foot}</Foot>
    </div>
  )
  if (running || change || visit)
    return page(
      theirs
        ? t`Something isn’t finished, and this device still looks after it. Finish it first.`
        : t`Something isn’t finished, and this device still looks after it. It finishes by itself in a few minutes.`,
      <Button
        onClick={() => (change ? open('/protection') : running ? follow(running.id) : open('/sites'))}
      >{t`See it`}</Button>,
    )
  return page(
    words
      ? t`It only leaves this device. Your money stays at your address, and your passkey or words open it again.`
      : t`It only leaves this device. Your money stays at your address, but your passkey is the only way back to it.`,
    words ? (
      <Button onClick={forget}>{t`Remove it`}</Button>
    ) : (
      <>
        <Button onClick={() => open('/protection/words')}>{t`Save backup words first`}</Button>
        <div className="pp-more">
          <TextButton onClick={forget}>{t`Remove anyway`}</TextButton>
        </div>
      </>
    ),
  )
}
