/** What they chose: money, colours, locking, the network, what's hidden. One page of short rows. */
import { NETWORKS, type NetworkId } from '@stillmine/core/config'
import { isRunning } from '@stillmine/core/flow'
import { CURRENCIES, type Currency, inNetwork, LOCKS, type Prefs } from '@stillmine/core/prefs'
import { checkServers, type ServerProblem } from '@stillmine/core/reach'
import { asFile } from '@stillmine/core/read/activity'
import { historySince } from '@stillmine/core/read/query'
import { useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useState } from 'react'
import { useLocation, useParams } from 'wouter'
import { useAround } from '../data.tsx'
import { AlertCircle, Check } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { useAroundWallet, useHome, useMoney, useOpenOn, useSaved, useWallet } from './bindings.tsx'
import { Page } from './frame.tsx'
import { useSorted } from './items.tsx'
import { site } from './link.ts'
import { Go, itemName, Logo, Net, OFFLINE, Tag, TextButton, Thumb, Wrong } from './pieces.tsx'

export default function SettingsPages() {
  const { page } = useParams<{ page?: string }>()
  switch (page) {
    case 'network':
      return <NetworkPage />
    case 'hidden':
      return <HiddenPage />
    case 'remove':
      return <RemovePage />
    case 'about':
      return <AboutPage />
    default:
      return <Settings />
  }
}

const Group = ({ name, children }: { name: string; children: ReactNode }) => (
  <section className="wl-group" aria-label={name}>
    <h2>{name}</h2>
    <ul>{children}</ul>
  </section>
)
/** The device's own list opens, so it works the same with a finger, a keyboard and a screen reader. */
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
    <label className="wl-set">
      <span className="wl-name">{name}</span>
      <select value={now} onChange={(e) => onPick(e.target.value as T)}>
        {all.map(([id, word]) => (
          <option key={id} value={id}>
            {word}
          </option>
        ))}
      </select>
    </label>
  </li>
)

const MINUTE = 60_000
const long = (ms: number) =>
  ms < 60 * MINUTE
    ? `${ms / MINUTE} minute${ms === MINUTE ? '' : 's'}`
    : `${ms / 60 / MINUTE} hour${ms === 60 * MINUTE ? '' : 's'}`
const THEMES: [Prefs['theme'], string][] = [
  ['device', 'Like this device'],
  ['light', 'Light'],
  ['dark', 'Dark'],
]
const nameOf = (c: Currency) => {
  const name = new Intl.DisplayNames('en', { type: 'currency' }).of(c) ?? c
  return `${c} · ${name}`
}

function Settings() {
  const { wallet } = useAroundWallet()
  const { prefs, wallet: saved } = useWallet()
  const { place, name } = useSaved()
  const { currency, rates } = useMoney()
  const hidden = useHidden()
  const [, go] = useLocation()
  const [typed, setTyped] = useState(name)
  const [links, setLinks] = useState(false)
  const file = useFile()
  const missing = currency !== 'USD' && !rates?.of[currency]
  return (
    <Page title="Settings" back="/">
      <Group name="This wallet">
        <li>
          <label className="wl-set">
            <span className="wl-name">Name</span>
            <input
              value={typed}
              maxLength={40}
              autoComplete="off"
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              onBlur={() => (typed.trim() ? void wallet.rename(typed) : setTyped(name))}
            />
          </label>
        </li>
        <Go to="/protection" end={saved?.words ? undefined : 'Save your words'}>
          Protection
        </Go>
        <Go to="/people">People</Go>
        <li>
          <button type="button" className="wl-row" disabled={file.is === 'busy'} onClick={file.save}>
            <span className="wl-name">Download my history</span>
            <span className="wl-picked" role="status">
              {file.is === 'busy'
                ? `${file.rows} so far`
                : file.is === 'done'
                  ? 'Saved'
                  : file.is === 'failed'
                    ? 'Couldn’t. Try again'
                    : 'The last year'}
            </span>
          </button>
        </li>
      </Group>
      <Group name="Stillmine">
        <Choice
          name="Currency"
          now={currency}
          all={CURRENCIES.map(
            (c) => [c, missing && c === currency ? `${c} · No rate, so dollars` : nameOf(c)] as const,
          )}
          onPick={(c) => void wallet.prefer({ currency: c })}
        />
        <Choice
          name="Look"
          now={prefs.theme}
          all={THEMES}
          onPick={(theme) => void wallet.prefer({ theme })}
        />
        <Choice
          name="Lock after"
          now={String(prefs.lock)}
          all={LOCKS.map((ms) => [String(ms), long(ms)] as const)}
          onPick={(ms) => void wallet.prefer({ lock: Number(ms) })}
        />
        <Go to="/settings/network" end={place.friendbot ? 'Test network' : 'Stellar'}>
          Network
        </Go>
        {hidden > 0 && (
          <Go to="/settings/hidden" end={String(hidden)}>
            Hidden
          </Go>
        )}
        {'registerProtocolHandler' in navigator && (
          <li>
            <button
              type="button"
              className="wl-row"
              onClick={() => {
                // The browser asks them itself. What's in the link stays after the #, so no server hears it.
                navigator.registerProtocolHandler('web+stellar', `${site}/app#%s`)
                setLinks(true)
              }}
            >
              <span className="wl-name">Open payment links here</span>
              {/* It never tells us what they answered. */}
              {links && <span className="wl-picked">Your browser asks</span>}
            </button>
          </li>
        )}
        <Go to="/settings/about">About</Go>
      </Group>
      {/* At the end of the list, not over it: the rows underneath looked as if they didn't exist. */}
      <div className="mt-6 grid gap-2.5">
        <Button quiet onClick={() => void wallet.lock()}>
          Lock now
        </Button>
        <TextButton onClick={() => go('/settings/remove')}>Remove this wallet</TextButton>
      </div>
    </Page>
  )
}

const YEAR = 365 * 86_400_000
/** A year of history, for a spreadsheet or whoever does their taxes. */
function useFile() {
  const { server } = useAroundWallet()
  const { network, owner } = useSaved()
  const [rows, setRows] = useState(0)
  const [is, setIs] = useState<'busy' | 'done' | 'failed'>()
  const save = async () => {
    setIs('busy')
    setRows(0)
    try {
      const all = await historySince(server, network, owner, Date.now() - YEAR, setRows)
      // The mark at the front tells spreadsheets it's UTF-8.
      const url = URL.createObjectURL(new Blob(['\ufeff', asFile(all)], { type: 'text/csv;charset=utf-8' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `stillmine-${new Date().toISOString().slice(0, 10)}.csv`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
      setIs('done')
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
  const coins = home?.coins.filter((c) => prefs.hiddenCoins.includes(inNetwork(network, c.id))) ?? []
  const show = (list: 'hiddenCoins' | 'hiddenItems', mark: string) =>
    void wallet.prefer((p) => ({ [list]: p[list].filter((x) => x !== mark) }))
  return (
    <Page title="Hidden" back="/settings" end={<Net />}>
      {!coins.length && !hidden.length && <p className="wl-say">Nothing is hidden.</p>}
      <ul className="mt-3">
        {coins.map((c) => (
          <li key={c.id} className="wl-row">
            <Logo id={c.id} code={c.code} />
            <span className="wl-name">{c.code}</span>
            <button
              type="button"
              className="wl-pill"
              onClick={() => show('hiddenCoins', inNetwork(network, c.id))}
            >
              Show
            </button>
          </li>
        ))}
        {hidden.map((i) => (
          <li key={i.collection + i.id} className="wl-row">
            <Thumb item={stranger(i) ? { ...i, name: undefined, picture: false } : i} />
            <span className="wl-name">{stranger(i) ? 'Unknown collectible' : itemName(i)}</span>
            <button
              type="button"
              className="wl-pill"
              onClick={() => show('hiddenItems', inNetwork(network, i.collection, i.id))}
            >
              Show
            </button>
          </li>
        ))}
      </ul>
    </Page>
  )
}

const SERVER: Record<ServerProblem, string> = {
  'not-a-link': 'That isn’t a link. It starts with https.',
  'no-answer': 'No answer from there.',
  'other-network': 'That server is on another network.',
  'not-the-same': 'Those two are on different networks.',
}

function NetworkPage() {
  const { wallet } = useAroundWallet()
  const { wallets, prefs } = useWallet()
  const { network, place } = useSaved()
  const { online } = useAround()
  const [, go] = useLocation()
  const client = useQueryClient()
  const own = prefs.servers?.[network]
  const [typing, setTyping] = useState(false)
  const [typed, setTyped] = useState({ horizon: '', rpc: '' })
  const [is, setIs] = useState<ServerProblem | 'busy'>()
  // Real money opens when our guard is there and has been checked. Nobody gets a wallet that can't work.
  const open = { mainnet: useOpenOn('mainnet'), testnet: useOpenOn('testnet') }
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
    setTyping(false)
    setIs(undefined)
  }
  const check = async () => {
    setIs('busy')
    const found = await checkServers(typed)
    if (typeof found === 'string') return setIs(found)
    if (found.network !== network) return setIs('other-network')
    await use(found.servers)
  }
  const field = (name: 'horizon' | 'rpc', says: string) => (
    <label className="wl-field">
      <Tag on={!!typed[name]}>{says}</Tag>
      <input
        className="w-full outline-none placeholder:text-soft"
        placeholder={`${says} server`}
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
    ['mainnet', 'Stellar', open.mainnet === false ? 'Real money. Not open yet' : 'Real money'],
    ['testnet', 'Test network', 'Test money, for trying things'],
  ]
  return (
    <Page title="Network" back="/settings">
      {/* On a small phone the two fields need all the room there is. */}
      <ul className="mt-3" hidden={typing}>
        {all.map(([n, name, note]) => (
          <li key={n}>
            <button
              type="button"
              className="wl-row"
              aria-pressed={n === network}
              disabled={n !== network && !open[n]}
              onClick={() => pick(n)}
            >
              <span className="wl-name">
                {name}
                <small>{note}</small>
              </span>
              {n === network && <Check size={20} />}
            </button>
          </li>
        ))}
      </ul>
      {typing ? (
        <form
          className="contents"
          onSubmit={(e) => {
            e.preventDefault()
            void check()
          }}
        >
          {/* Over the fields, where the button can't cover it on a small phone. */}
          <div className="wl-under mt-3">
            {!online ? (
              <Wrong>{OFFLINE}</Wrong>
            ) : is && is !== 'busy' ? (
              <Wrong>
                {SERVER[is]}
                {is === 'other-network' && place.friendbot && ' Use a test network one.'}
              </Wrong>
            ) : (
              <p>Only use a server you trust.</p>
            )}
          </div>
          {field('horizon', 'Horizon')}
          {field('rpc', 'RPC')}
          <div className="wl-foot">
            <Button type="submit" busy={is === 'busy'} disabled={!online || !typed.horizon || !typed.rpc}>
              Use these
            </Button>
            <TextButton onClick={() => setTyping(false)}>Cancel</TextButton>
          </div>
        </form>
      ) : own ? (
        <div className="wl-foot">
          <p className="wl-say">
            Reading and sending through {new URL(own.horizon).host}. Stellar’s public servers still check
            payments.
          </p>
          <Button quiet onClick={() => void use()}>
            Go back to ours
          </Button>
        </div>
      ) : (
        <div className="wl-foot">
          <TextButton onClick={() => setTyping(true)}>Use my own server</TextButton>
        </div>
      )}
    </Page>
  )
}

function RemovePage() {
  const { wallet } = useAroundWallet()
  const { wallet: saved, actions, change } = useWallet()
  const { name } = useSaved()
  const [, go] = useLocation()
  const busy = actions.some(isRunning) || !!change
  const words = saved?.words === 'saved'
  const theirs = actions.some((a) => a.state === 'halfway' && a.stuck) || !!change?.stopped
  const forget = () => {
    go('/', { replace: true })
    void wallet.forgetWallet()
  }
  if (busy)
    return (
      <Page
        title="Something isn’t finished"
        back="/settings"
        mark={<AlertCircle size={26} />}
        asks
        end={<Net />}
      >
        <p className="wl-say">
          This device still looks after it.{' '}
          {theirs ? 'Finish it first.' : 'It finishes by itself in a few minutes.'}
        </p>
        <div className="wl-foot">
          <Button onClick={() => go(change ? '/protection' : '/')}>See it</Button>
        </div>
      </Page>
    )
  return (
    <Page title={`Remove ${name}?`} back="/settings" mark={<AlertCircle size={26} />} asks end={<Net />}>
      <p className="wl-say">
        Only from this device.{' '}
        {words
          ? 'Your passkey or your backup words open it again.'
          : 'Without backup words, your passkey is the only way back in.'}
      </p>
      <div className="wl-foot">
        {words ? (
          <Button onClick={forget}>Remove it</Button>
        ) : (
          <>
            <Button onClick={() => go('/protection/words')}>Save backup words first</Button>
            <TextButton onClick={forget}>Remove anyway</TextButton>
          </>
        )}
      </div>
    </Page>
  )
}

function AboutPage() {
  const { network } = useSaved()
  const { rates } = useMoney()
  const out = (href: string, name: string, note?: string) => (
    <li>
      <a href={href} target="_blank" rel="noreferrer" className="wl-row">
        <span className="wl-name">
          {name}
          {note && <small>{note}</small>}
        </span>
      </a>
    </li>
  )
  return (
    <Page title="About" back="/settings">
      <p className="wl-say">
        Stillmine guards money with a <span className="whitespace-nowrap">quantum-safe</span> key. Stellar’s
        own network isn’t <span className="whitespace-nowrap">quantum-safe</span> yet.
      </p>
      <ul className="mt-3">
        {out('https://github.com/Blockchain-Oracle/stillmine', 'Source code')}
        {out(
          'https://github.com/Blockchain-Oracle/stillmine/issues/new',
          'Tell us something',
          'Public, on GitHub',
        )}
        {out('/credits.txt', 'What it’s made with', 'Libraries, icons and lists')}
        {out(`${NETWORKS[network].explorer}`, 'Stellar’s public record')}
      </ul>
      {rates && (
        <p className="wl-say">
          Exchange rates: {rates.by}, {rates.day}.
        </p>
      )}
    </Page>
  )
}
