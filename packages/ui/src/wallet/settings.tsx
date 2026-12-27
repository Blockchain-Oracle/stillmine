/** What they chose: money, colours, locking, the network, what's hidden. One page of short rows, and a few behind them. */

import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import type { NetworkId } from '@stillmine/core/config'
import { isRunning } from '@stillmine/core/flow'
import { CURRENCIES, type Currency, inNetwork, LOCKS, type Prefs } from '@stillmine/core/prefs'
import { checkServers, type ServerProblem } from '@stillmine/core/reach'
import { asFile } from '@stillmine/core/read/activity'
import { historySince } from '@stillmine/core/read/query'
import { capital, LANGUAGES, type Language, locale } from '@stillmine/core/say'
import { useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useState } from 'react'
import { useLocation, useParams } from 'wouter'
import { useHistoryState } from 'wouter/use-browser-location'
import { useAround } from '../data.tsx'
import { Check, LinkExternal } from '../icons.tsx'
import { setLanguage } from '../language.tsx'
import { Button } from '../parts.tsx'
import { saveFile } from '../save.ts'
import { useAroundWallet, useHome, useMoney, useOpenOn, useSaved, useWallet } from './bindings.tsx'
import { Title, useBack, useFollow, useOpen } from './frame.tsx'
import { useSorted } from './items.tsx'
import { onWeb, site } from './link.ts'
import { itemName, Logo, offline, Tag, TextButton, Thumb, Wrong } from './pieces.tsx'
import { Own } from './protection/own.tsx'
import { ToldPage, useAllowed, useCanTell } from './told.tsx'

export default function SettingsPages() {
  const { page } = useParams<{ page?: string }>()
  switch (page) {
    case 'network':
      return <NetworkPage />
    case 'hidden':
      return <HiddenPage />
    case 'remove':
      return <RemovePage />
    case 'notifications':
      return <ToldPage />
    case 'about':
      return <AboutPage />
    default:
      return <Settings />
  }
}

const Group = ({ name, children }: { name: string; children: ReactNode }) => (
  <section aria-label={name}>
    <h2 className="sc-head">{name}</h2>
    <ul className="sc-list sc-set">{children}</ul>
  </section>
)
/** What it's called, and what's chosen there now. */
const Said = ({ name, now, live }: { name: string; now?: string | undefined; live?: boolean }) => (
  <>
    <span className="sc-what">
      <b>{name}</b>
    </span>
    {(now || live) && (
      <span className="sc-end" role={live ? 'status' : undefined}>
        {now}
      </span>
    )}
  </>
)
/** A row with a page of its own. */
function Go({ to, name, now }: { to: string; name: string; now?: string | undefined }) {
  const open = useOpen()
  return (
    <li>
      <button type="button" className="sc-row" onClick={() => open(to)}>
        <Said {...{ name, now }} />
      </button>
    </li>
  )
}
/** The device's own list opens from anywhere on the row, so it works the same with a finger, a keyboard and a screen reader. */
const Choice = <T extends string>({
  name,
  now,
  all,
  onPick,
}: {
  name: string
  now: T
  all: readonly (readonly [T, string])[]
  onPick: (t: T) => void
}) => (
  <li>
    <div className="sc-row sc-choice">
      <span className="contents" aria-hidden="true">
        <Said {...{ name }} now={all.find(([id]) => id === now)?.[1]} />
      </span>
      <select aria-label={name} value={now} onChange={(e) => onPick(e.target.value as T)}>
        {all.map(([id, word]) => (
          <option key={id} value={id}>
            {word}
          </option>
        ))}
      </select>
    </div>
  </li>
)

const MINUTE = 60_000
const long = (ms: number) =>
  ms < 60 * MINUTE
    ? plural(ms / MINUTE, { one: '# minute', other: '# minutes' })
    : plural(ms / 60 / MINUTE, { one: '# hour', other: '# hours' })
const themes = (): [Prefs['theme'], string][] => [
  ['device', t`Like this device`],
  ['light', t`Light`],
  ['dark', t`Dark`],
]
const languages = (): [Prefs['language'], string][] => [
  ['device', t`Like this device`],
  ...(Object.keys(LANGUAGES) as Language[]).map((l): [Language, string] => [l, LANGUAGES[l].name]),
]
const nameOf = (c: Currency) => {
  const name = new Intl.DisplayNames(locale(), { type: 'currency' }).of(c) ?? c
  return `${c} · ${capital(name)}`
}

function Settings() {
  const { wallet } = useAroundWallet()
  const { prefs, wallet: saved, sites } = useWallet()
  const connected = sites?.all?.filter((s) => s.at === 'here').length
  const { place, name } = useSaved()
  const { currency, rates } = useMoney()
  const hidden = useHidden()
  const open = useOpen()
  const back = useBack()
  const tells = useCanTell()
  const allowed = useAllowed()
  const [typed, setTyped] = useState(name)
  const [links, setLinks] = useState(false)
  const file = useFile()
  const [lost, setLost] = useState(false)
  const pick = async (language: Prefs['language']) => {
    setLost(false)
    try {
      await setLanguage(language)
      await wallet.prefer({ language })
    } catch {
      setLost(true)
    }
  }
  const missing = currency !== 'USD' && !rates?.of[currency]
  return (
    <Own step="settings" onBack={back}>
      <Title className="sc-title">{t`Settings`}</Title>
      <Group name={t`This wallet`}>
        <li>
          <label className="sc-row">
            <Said name={t`Name`} />
            <input
              className="sc-end"
              aria-label={t`Name`}
              value={typed}
              maxLength={40}
              autoComplete="off"
              enterKeyHint="done"
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              onBlur={() => (typed.trim() ? void wallet.rename(typed) : setTyped(name))}
            />
          </label>
        </li>
        <Go to="/protection" name={t`Safety`} now={saved?.words ? undefined : t`Save your words`} />
        <Go to="/people" name={t`People`} />
        <Go to="/sites" name={t`Other sites`} now={connected ? String(connected) : undefined} />
        <li>
          <button type="button" className="sc-row" disabled={file.is === 'busy'} onClick={file.save}>
            <Said
              live
              name={t`Download my history`}
              now={
                file.is === 'busy'
                  ? plural(file.rows, { one: '# so far', other: '# so far' })
                  : file.is === 'done'
                    ? t`Saved`
                    : file.is === 'failed'
                      ? t`Couldn’t. Try again`
                      : t`The last year`
              }
            />
          </button>
        </li>
      </Group>
      <Group name="Stillmine">
        <Choice
          name={t`Currency`}
          now={currency}
          all={CURRENCIES.map(
            (c) => [c, missing && c === currency ? t`${c} · No rate, so dollars` : nameOf(c)] as const,
          )}
          onPick={(c) => void wallet.prefer({ currency: c })}
        />
        <Choice name={t`Language`} now={prefs.language} all={languages()} onPick={pick} />
        {lost && (
          <li>
            <Wrong>{t`Couldn’t load that language.`}</Wrong>
          </li>
        )}
        <Choice
          name={t`Look`}
          now={prefs.theme}
          all={themes()}
          onPick={(theme) => void wallet.prefer({ theme })}
        />
        <Choice
          name={t`Lock after`}
          now={String(prefs.lock)}
          all={LOCKS.map((ms) => [String(ms), long(ms)] as const)}
          onPick={(ms) => void wallet.prefer({ lock: Number(ms) })}
        />
        {tells && (
          <Go
            to="/settings/notifications"
            name={t`Notifications`}
            now={prefs.told === 'on' && allowed !== 'no' ? t`On` : t`Off`}
          />
        )}
        <Go to="/settings/network" name={t`Network`} now={place.friendbot ? t`Test network` : 'Stellar'} />
        {hidden > 0 && <Go to="/settings/hidden" name={t`Hidden`} now={String(hidden)} />}
        {onWeb && 'registerProtocolHandler' in navigator && (
          <li>
            <button
              type="button"
              className="sc-row"
              onClick={() => {
                // The browser asks them itself. What's in the link stays after the #, so no server hears it.
                navigator.registerProtocolHandler('web+stellar', `${site}/app#%s`)
                setLinks(true)
              }}
            >
              {/* It never tells us what they answered. */}
              <Said live name={t`Open payment links here`} now={links ? t`Your browser asks` : undefined} />
            </button>
          </li>
        )}
        <Go to="/settings/about" name={t`About`} />
      </Group>
      {/* At the end of the list, not over it: the rows underneath looked as if they didn't exist. */}
      <div className="mt-6 grid gap-2.5">
        <Button quiet onClick={() => void wallet.lock()}>
          {t`Lock now`}
        </Button>
        <TextButton onClick={() => open('/settings/remove')}>{t`Remove this wallet`}</TextButton>
      </div>
    </Own>
  )
}

const YEAR = 365 * 86_400_000
/** A year of history, for a spreadsheet or whoever does their taxes. */
function useFile() {
  const { server } = useAroundWallet()
  const { network, owner, guard } = useSaved()
  const [rows, setRows] = useState(0)
  const [is, setIs] = useState<'busy' | 'done' | 'failed'>()
  const save = async () => {
    setIs('busy')
    setRows(0)
    try {
      const all = await historySince(server, network, owner, Date.now() - YEAR, setRows, guard)
      // The mark at the front tells spreadsheets it's UTF-8.
      const name = `stillmine-${new Date().toISOString().slice(0, 10)}.csv`
      setIs((await saveFile(name, `\ufeff${asFile(all)}`, 'text/csv')) ? 'done' : undefined)
    } catch {
      setIs('failed')
    }
  }
  return { rows, is, save }
}

function useHidden() {
  const { prefs } = useWallet()
  const { network } = useSaved()
  const here = (l: string[]) => l.filter((x) => x.startsWith(`${network} `)).length
  return here(prefs.hiddenCoins) + here(prefs.hiddenItems)
}

function HiddenPage() {
  const { wallet } = useAroundWallet()
  const { network } = useSaved()
  const { prefs } = useWallet()
  const { data: home } = useHome()
  const { hidden, stranger } = useSorted()
  const back = useBack('/settings')
  const coins = home?.coins.filter((c) => prefs.hiddenCoins.includes(inNetwork(network, c.id))) ?? []
  const show = (list: 'hiddenCoins' | 'hiddenItems', mark: string) =>
    void wallet.prefer((p) => ({ [list]: p[list].filter((x) => x !== mark) }))
  return (
    <Own step="hidden" onBack={back}>
      <Title className="sc-title">{t`Hidden`}</Title>
      {!coins.length && !hidden.length && <p className="sc-say">{t`Nothing is hidden.`}</p>}
      <ul className="sc-list">
        {coins.map((c) => (
          <Away
            key={c.id}
            mark={<Logo id={c.id} code={c.code} />}
            name={c.code}
            onShow={() => show('hiddenCoins', inNetwork(network, c.id))}
          />
        ))}
        {hidden.map((i) => (
          <Away
            key={i.collection + i.id}
            // A stranger's picture and words stay unseen until it's opened.
            mark={<Thumb item={stranger(i) ? { ...i, name: undefined, picture: false } : i} />}
            name={stranger(i) ? t`Unknown collectible` : itemName(i)}
            onShow={() => show('hiddenItems', inNetwork(network, i.collection, i.id))}
          />
        ))}
      </ul>
    </Own>
  )
}
const Away = ({ mark, name, onShow }: { mark: ReactNode; name: string; onShow: () => void }) => (
  <li className="sc-row">
    {mark}
    <span className="sc-what">
      <b>{name}</b>
    </span>
    <button type="button" className="wl-pill" aria-label={t`Show ${name}`} onClick={onShow}>
      {t`Show`}
    </button>
  </li>
)

const SERVER: Record<ServerProblem, string> = {
  get 'not-a-link'() {
    return t`That isn’t a link. It starts with https.`
  },
  get 'no-answer'() {
    return t`No answer from there.`
  },
  get 'other-network'() {
    return t`That server is on another network.`
  },
  get 'not-the-same'() {
    return t`Those two are on different networks.`
  },
}

function NetworkPage() {
  const { wallet } = useAroundWallet()
  const { wallets, prefs } = useWallet()
  const { network, place } = useSaved()
  const { online } = useAround()
  const [, go] = useLocation()
  const client = useQueryClient()
  const own = prefs.servers?.[network]
  const open = useOpen()
  const back = useBack('/settings')
  /** Their own servers have a place in the history, so Back finds the two networks again. */
  const typing = !!useHistoryState<{ own?: boolean } | null>()?.own
  const done = () => window.history.back()
  const [typed, setTyped] = useState({ horizon: '', rpc: '' })
  const [is, setIs] = useState<ServerProblem | 'busy'>()
  // Real money opens when our guard is there and has been checked. Nobody gets a wallet that can't work.
  const works = { mainnet: useOpenOn('mainnet'), testnet: useOpenOn('testnet') }
  const pick = (to: NetworkId) => {
    if (to === network) return
    const there = wallets.find((w) => w.network === to)
    go('/', { replace: true })
    if (there) void wallet.pick(there)
    else wallet.add(to)
  }
  const use = async (servers?: typeof typed) => {
    await wallet.prefer((p) => ({ servers: { ...p.servers, [network]: servers } }))
    await client.invalidateQueries({ queryKey: [network] })
    setIs(undefined)
  }
  const check = async () => {
    setIs('busy')
    const found = await checkServers(typed)
    if (typeof found === 'string') return setIs(found)
    if (found.network !== network) return setIs('other-network')
    await use(found.servers)
    done()
  }
  const field = (name: 'horizon' | 'rpc', says: string) => (
    <label className="wl-field">
      <Tag on={!!typed[name]}>{says}</Tag>
      <input
        className="w-full outline-none placeholder:text-soft"
        placeholder={t`${says} server`}
        inputMode="url"
        value={typed[name]}
        onChange={(e) => {
          setIs(undefined)
          setTyped({ ...typed, [name]: e.target.value })
        }}
        spellCheck={false}
        autoCapitalize="none"
        autoComplete="off"
      />
    </label>
  )
  const all: [NetworkId, string, string][] = [
    ['mainnet', 'Stellar', works.mainnet === false ? t`Real money. Not open yet` : t`Real money`],
    ['testnet', t`Test network`, t`Test money, for trying things`],
  ]
  if (typing)
    return (
      <Own step="own" onBack={done}>
        <Title className="sc-title">{t`Your own server`}</Title>
        <p className="sc-say">{t`Only use a server you trust.`}</p>
        <form
          className="contents"
          onSubmit={(e) => {
            e.preventDefault()
            void check()
          }}
        >
          {field('horizon', 'Horizon')}
          {field('rpc', 'RPC')}
          <div className="sc-foot">
            <Wrong>
              {!online
                ? offline()
                : is &&
                  is !== 'busy' &&
                  [SERVER[is], is === 'other-network' && place.friendbot && t`Use a test network one.`]
                    .filter(Boolean)
                    .join(' ')}
            </Wrong>
            <Button type="submit" busy={is === 'busy'} disabled={!online || !typed.horizon || !typed.rpc}>
              {t`Use these`}
            </Button>
          </div>
        </form>
      </Own>
    )
  return (
    <Own step="network" onBack={back}>
      <Title className="sc-title">{t`Network`}</Title>
      <ul className="sc-list">
        {all.map(([n, name, note]) => (
          <li key={n}>
            <button
              type="button"
              className="sc-row"
              aria-pressed={n === network}
              disabled={n !== network && !works[n]}
              onClick={() => pick(n)}
            >
              <span className="sc-what">
                <b>{name}</b>
                <small>{note}</small>
              </span>
              {n === network && <Check size={20} />}
            </button>
          </li>
        ))}
      </ul>
      <div className="sc-foot">
        {own ? (
          <>
            <p className="sc-say text-center">
              <Trans>Using {new URL(own.horizon).host}. Stellar’s public servers still check payments.</Trans>
            </p>
            <Button quiet onClick={() => void use()}>
              {t`Go back to ours`}
            </Button>
          </>
        ) : (
          <TextButton onClick={() => open('/settings/network', { own: true })}>
            {t`Use my own server`}
          </TextButton>
        )}
      </div>
    </Own>
  )
}

function RemovePage() {
  const { wallet } = useAroundWallet()
  const { wallet: saved, actions, change, sites } = useWallet()
  const { name } = useSaved()
  const [, go] = useLocation()
  const open = useOpen()
  const follow = useFollow()
  const back = useBack('/settings')
  const running = actions.find(isRunning)
  // This device holds what closes the address again, in case our server can't.
  const visit = !!sites?.visit || (!!sites?.yes && !(sites.yes.end || sites.yes.no || sites.yes.stopped))
  const busy = !!running || !!change || visit
  const words = saved?.words === 'saved'
  const theirs = actions.some((a) => a.state === 'halfway' && a.stuck) || !!change?.stopped
  const forget = () => {
    go('/', { replace: true })
    void wallet.forgetWallet()
  }
  if (busy)
    return (
      <Own step="busy" onBack={back}>
        <Title className="sc-title">{t`Something isn’t finished`}</Title>
        <p className="sc-say">
          {theirs
            ? t`This device still looks after it. Finish it first.`
            : t`This device still looks after it. It finishes by itself in a few minutes.`}
        </p>
        <div className="sc-foot">
          <Button
            onClick={() => (change ? go('/protection') : running ? follow(running.id) : go('/sites'))}
          >{t`See it`}</Button>
        </div>
      </Own>
    )
  return (
    <Own step="remove" onBack={back}>
      <Title className="sc-title">{t`Remove ${name}?`}</Title>
      <p className="sc-say">
        {words
          ? t`Only from this device. Your passkey or words open it again.`
          : t`Only from this device. Your passkey is the only way back in.`}
      </p>
      <div className="sc-foot">
        {words ? (
          <Button onClick={forget}>{t`Remove it`}</Button>
        ) : (
          <>
            <Button onClick={() => open('/protection/words')}>{t`Save backup words first`}</Button>
            <TextButton onClick={forget}>{t`Remove anyway`}</TextButton>
          </>
        )}
      </div>
    </Own>
  )
}

function AboutPage() {
  const { place, owner } = useSaved()
  const { rates } = useMoney()
  const back = useBack('/settings')
  const out = (href: string, name: string, note?: string) => (
    <li>
      <a href={href} target="_blank" rel="noreferrer" className="sc-row">
        <span className="sc-what">
          <b>{name}</b>
          {note && <small>{note}</small>}
        </span>
        <LinkExternal size={18} className="flex-none text-soft" />
      </a>
    </li>
  )
  return (
    <Own step="about" onBack={back}>
      <Title className="sc-title">{t`About`}</Title>
      <p className="sc-say">
        <Trans>
          Your key here is <span className="whitespace-nowrap">quantum-safe</span>. Stellar’s own network
          isn’t yet.
        </Trans>
      </p>
      <ul className="sc-list">
        {out(
          `${place.explorer}/account/${owner}`,
          t`Your address, for everyone to see`,
          t`Stellar’s public record`,
        )}
        {out('https://github.com/Blockchain-Oracle/stillmine', t`Source code`, t`Public, on GitHub`)}
        {out(
          'https://github.com/Blockchain-Oracle/stillmine/issues/new',
          t`Tell us something`,
          t`Public, on GitHub`,
        )}
        {out('/credits.txt', t`What it’s made with`, t`Libraries, icons and lists`)}
      </ul>
      {rates && (
        <p className="sc-say">
          <Trans>
            Exchange rates: {rates.by}, {rates.day}.
          </Trans>
        </p>
      )}
    </Own>
  )
}
