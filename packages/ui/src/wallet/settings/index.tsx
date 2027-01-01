/**
 * Settings: whose wallet it is, the three places worth going to with what's in them now, and every choice. What has a few
 * answers is chosen in its row. What has many opens in the drawer over this page.
 */
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ABOUT, wants } from '@stillmine/core/alerts'
import { DOCS, X } from '@stillmine/core/config'
import { LANGUAGES } from '@stillmine/core/say'
import type { SiteNow } from '@stillmine/core/wallet'
import { short } from '@stillmine/core/words'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useLocation, useParams } from 'wouter'
import { Bell, Down, Eye, Plus, Seal } from '../../icons/bold.tsx'
import {
  About,
  Bin,
  Chain,
  Devices,
  File,
  Keys,
  Money,
  Plugs,
  Shut,
  Speech,
  Time,
  World,
} from '../../icons/bold-find.tsx'
import { Pencil, Tick } from '../../icons/bold-more.tsx'
import { Copy, type Icon, LinkExternal } from '../../icons.tsx'
import { useStanding } from '../balance.tsx'
import { useAroundWallet, useHealth, useHome, useSaved, useVisits, useWallet } from '../bindings.tsx'
import { useEveryone } from '../everyone.tsx'
import { Face } from '../face.tsx'
import { Flag } from '../flag.tsx'
import { Top, useBack, useOpen, useReadTo, useWide } from '../frame.tsx'
import { onWeb, site } from '../link.ts'
import { addressOf, Whole } from '../pieces-more.tsx'
import { trouble } from '../protection/says.ts'
import { Bar, Head } from '../send/bar.tsx'
import { Portrait } from '../send/portrait.tsx'
import { SiteLogo } from '../sites/logo.tsx'
import { useAllowed, useCanTell } from '../told.tsx'
import { again } from '../tour/seen.ts'
import { ahead } from './drawer.tsx'
import { useFile } from './file.ts'
import { LockAfter, Looks } from './looks.tsx'
import { Row } from './row.tsx'
import '../swap/swap.css'
import '../send/send.css'
import './settings.css'

export default function Settings({ top }: { top?: ReactNode }) {
  const { page: at } = useParams<{ page?: string }>()
  const page = useReadTo()
  const back = useBack('/')
  const wide = useWide()
  const visits = useVisits()
  const end = useRef<HTMLElement>(null)
  useEffect(ahead, [])
  // Search and old links ask for what stands at the end.
  useEffect(() => {
    if (at === 'about') end.current?.scrollIntoView({ block: 'center' })
  }, [at])
  return (
    <main className="sc sw st" ref={page}>
      {wide ? <Top>{top}</Top> : <Bar title={t`Settings`} onBack={back} />}
      <div className="sw-main">
        {wide && <Head title={t`Settings`} onBack={back} />}
        <div className="st-both">
          {/* The address is shown to be copied, so it's only here where they have a wallet. */}
          {!visits && (
            <div className="st-side">
              <Whose />
              <div className="st-tiles">
                <Safety />
                <People />
                <Sites />
              </div>
            </div>
          )}
          <div className="st-all">
            <Choices />
            <End at={end} />
          </div>
        </div>
      </div>
    </main>
  )
}

/** The face, its name, which is typed right here, and the address. */
function Whose() {
  const { wallet } = useAroundWallet()
  const { network, owner, name } = useSaved()
  const [typed, setTyped] = useState(name)
  const [copied, setCopied] = useState(false)
  /** It can't be copied here, so all of it is there to be selected. */
  const [whole, setWhole] = useState(false)
  useEffect(() => {
    if (!copied) return
    const id = setTimeout(() => setCopied(false), 2_000)
    return () => clearTimeout(id)
  }, [copied])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(owner)
      setCopied(true)
    } catch {
      setWhole(true)
    }
  }
  return (
    <section className="st-whose">
      <Portrait of={owner} name={name} size={104} />
      <label className="st-name">
        <input
          aria-label={t`Name`}
          value={typed}
          size={Math.max(4, typed.length)}
          maxLength={40}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="done"
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          onBlur={() => (typed.trim() ? void wallet.rename(typed) : setTyped(name))}
        />
        <Pencil size={16} />
      </label>
      {whole ? (
        <p className="st-whole">
          <Whole of={owner} />
        </p>
      ) : (
        <div className="st-at">
          <button type="button" aria-label={copied ? t`Copied` : t`Copy address`} onClick={copy}>
            <bdi>{short(owner)}</bdi>
            {copied ? <Tick size={15} /> : <Copy size={15} />}
          </button>
          <a href={addressOf(network, owner)} target="_blank" rel="noreferrer">
            {t`Public record`} <LinkExternal size={15} />
          </a>
        </div>
      )}
    </section>
  )
}

const Tile = ({
  to,
  name,
  says,
  wrong,
  children,
}: {
  to: string
  name: string
  says: ReactNode
  wrong?: boolean
  children: ReactNode
}) => {
  const open = useOpen()
  return (
    <button type="button" className="st-tile" onClick={() => open(to)}>
      <span className="st-marks" aria-hidden="true">
        {children}
      </span>
      <b>{name}</b>
      <small data-wrong={wrong || undefined}>{says}</small>
    </button>
  )
}

/** What guards it, each with a mark. One that's missing is an empty place. */
function Safety() {
  const { wallet: saved } = useWallet()
  const { keys } = useSaved()
  const { data: home } = useHome()
  const { data: h } = useHealth()
  const [, stands] = useStanding(false)
  const words = !!saved?.words
  const devices = h?.keys.filter((k) => keys?.[k]?.is !== 'words').length
  const wrong = trouble(h)?.title
  const says =
    wrong ??
    (words
      ? [stands, stands && devices && plural(devices, { one: '# device', other: '# devices' })]
          .filter(Boolean)
          .join(' · ')
      : t`Save your backup words`)
  const guards: [Icon, boolean][] = [
    [Seal, !!home?.opened && !home.oldKey],
    [Devices, true],
    [Keys, words],
  ]
  return (
    <Tile to="/protection" name={t`Safety`} says={says} wrong={!!wrong}>
      {guards.map(([Mark, on], i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: always the same three
        <i key={i} data-none={!on || undefined}>
          {on ? <Mark size={18} /> : <Plus size={14} />}
        </i>
      ))}
    </Tile>
  )
}

/** This many faces, and then only their names. */
const FACES = 4
function People() {
  const { all, waits } = useEveryone()
  const first = all.slice(0, FACES)
  return (
    <Tile
      to="/people"
      name={t`People`}
      says={
        waits
          ? undefined
          : first.length
            ? first.map((p) => p.name ?? p.star ?? short(p.of)).join(', ')
            : t`Save someone`
      }
    >
      {first.map((p) => (
        <Face key={p.of} of={p.of} name={p.name} size={34} />
      ))}
      {!waits && !first.length && (
        <i data-none>
          <Plus size={14} />
        </i>
      )}
    </Tile>
  )
}

function Sites() {
  const all = useWallet().sites?.all?.filter((s): s is Extract<SiteNow, { at: 'here' }> => s.at === 'here')
  return (
    <Tile
      to="/sites"
      name={t`Other sites`}
      says={all?.length ? plural(all.length, { one: '# connected', other: '# connected' }) : t`Connect one`}
    >
      {all?.length ? (
        all.slice(0, FACES).map((s) => <SiteLogo key={s.id} of={s.who} size={34} />)
      ) : (
        <i>
          <Plugs size={18} />
        </i>
      )}
    </Tile>
  )
}

/** How many prices they wait for, and otherwise whether they hear from us at all. */
function useHears() {
  const { prefs } = useWallet()
  const can = !!useCanTell()
  const may = useAllowed() === 'yes'
  const on = can && may && ABOUT.some((what) => wants(prefs, what))
  const many = prefs.alerts?.length ?? 0
  if (many) return plural(many, { one: '# price alert', other: '# price alerts' })
  return on ? t`On` : t`Off`
}

function Choices() {
  const { wallet } = useAroundWallet()
  const { prefs } = useWallet()
  const { network, words, key, keys } = useSaved()
  /** They were made on this device, so it can show them. */
  const shows = Object.values(keys ?? {}).some((k) => k.copy?.to === key)
  const here = (l: string[]) => l.filter((x) => x.startsWith(`${network} `)).length
  const hidden = here(prefs.hiddenCoins) + here(prefs.hiddenItems)
  const own = prefs.servers?.[network]
  const file = useFile()
  const [, go] = useLocation()
  const [links, setLinks] = useState(false)
  /** What's about a wallet waits until there is one. */
  const visits = useVisits()
  return (
    <>
      <div className="st-box">
        <Looks />
        <ul>
          <Row
            Mark={Money}
            name={t`Currency`}
            end={
              <>
                <Flag of={prefs.currency} size={20} /> {prefs.currency}
              </>
            }
            to="/settings/currency"
          />
          <Row
            Mark={Speech}
            name={t`Language`}
            end={
              prefs.language === 'device' ? (
                t`Like this device`
              ) : (
                <>
                  <Flag of={prefs.language} size={20} /> {LANGUAGES[prefs.language].name}
                </>
              )
            }
            to="/settings/language"
          />
          {!visits && (
            <Row
              Mark={Eye}
              name={t`Shown on Home`}
              end={hidden ? plural(hidden, { one: '# hidden', other: '# hidden' }) : t`Everything`}
              to="/settings/hidden"
            />
          )}
          <Row Mark={Bell} name={t`Messages`} end={useHears()} to="/settings/messages" />
        </ul>
      </div>
      <div className="st-box">
        <ul>
          <li className="st-row">
            <Time size={20} />
            <b>{t`Lock after`}</b>
            <LockAfter />
          </li>
          <Row Mark={Shut} name={t`Lock now`} onPress={() => void wallet.lock()} />
          {!visits && (
            <Row
              Mark={Keys}
              name={t`Backup words`}
              end={!words ? t`Not saved yet` : shows ? t`Show` : undefined}
              to="/protection/words"
            />
          )}
        </ul>
      </div>
      <div className="st-box">
        <ul>
          {!visits && (
            <>
              <Row
                Mark={About}
                name={t`Show me around`}
                onPress={() => {
                  again()
                  go('/')
                }}
              />
              <Row
                Mark={File}
                name={t`Download my history`}
                disabled={file.is === 'busy'}
                onPress={file.save}
                end={
                  file.is === 'busy' ? (
                    plural(file.rows, { one: '# so far', other: '# so far' })
                  ) : file.is === 'done' ? (
                    t`Saved`
                  ) : file.is === 'failed' ? (
                    t`Couldn’t. Try again`
                  ) : (
                    <>
                      {t`The last year`} <Down size={16} />
                    </>
                  )
                }
              />
            </>
          )}
          {onWeb && 'registerProtocolHandler' in navigator && (
            <Row
              Mark={Chain}
              name={t`Open payment links here`}
              // It never tells us what they answered.
              end={links ? t`Your browser asks` : undefined}
              onPress={() => {
                // The browser asks them itself. What's in the link stays after the #, so no server hears it.
                navigator.registerProtocolHandler('web+stellar', `${site}/app#%s`)
                setLinks(true)
              }}
            />
          )}
          <Row
            Mark={World}
            name={t`Server`}
            end={own ? <bdi>{new URL(own.horizon).host}</bdi> : t`Ours`}
            to="/settings/network"
          />
        </ul>
      </div>
      {!visits && (
        <div className="st-box">
          <ul>
            <Row Mark={Bin} name={t`Remove this wallet`} to="/settings/remove" />
          </ul>
        </div>
      )}
    </>
  )
}

const CODE = 'https://github.com/Blockchain-Oracle/stillmine'
const End = ({ at }: { at: React.Ref<HTMLElement> }) => (
  <footer className="st-end" ref={at}>
    {!useVisits() && (
      <p>
        <Trans>
          Your key here is <span className="whitespace-nowrap">quantum-safe</span>. Stellar’s own network
          isn’t yet.
        </Trans>
      </p>
    )}
    <nav aria-label={t`About`}>
      {(
        [
          [DOCS, t`Docs`],
          [CODE, t`Source code`],
          [`${CODE}/issues/new`, t`Tell us something`],
          [X, 'X @StillmineWallet'],
          ['/credits.txt', t`What it’s made with`],
        ] as const
      ).map(([href, name]) => (
        <a key={href} {...{ href }} target="_blank" rel="noreferrer">
          {name}
        </a>
      ))}
    </nav>
  </footer>
)
