/** Bringing in an address someone already has: its words, which address it is, and what will change on it. */

import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import type { Found, Place } from '@stillmine/core/bring'
import { asksOf } from '@stillmine/core/bring/count'
import { readTyped } from '@stillmine/core/bring/words'
import { MOST_COINS, NETWORKS, RESERVE, SET_ASIDE, TIME } from '@stillmine/core/config'
import { toUnits } from '@stillmine/core/money'
import type { Account } from '@stillmine/core/read'
import { day, listed, ltr } from '@stillmine/core/say'
import type { Looking as Connected } from '@stillmine/core/wallet'
import { STOP, short, typedProblem } from '@stillmine/core/words'
import { type FormEvent, type ReactNode, useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../../data.tsx'
import { ChevronRight, FaceId } from '../../../icons.tsx'
import { Button } from '../../../parts.tsx'
import { useAroundWallet, useNetwork, useWaited } from '../../bindings.tsx'
import { Title } from '../../frame.tsx'
import { site } from '../../link.ts'
import { canTake, usePasskey } from '../../outside.tsx'
import { brief, CopyButton, exact, Logo, offline, SeeRest, TextButton, Wrong } from '../../pieces.tsx'
import { Scene } from '../../scene.tsx'
import { MoneyAt } from '../../theirs-money.tsx'
import { useWhole } from '../../whole.ts'
import { NewKey } from './newkey.tsx'
import { NotTyped } from './not-typed.tsx'
import { useTyped, WordsField } from './words-field.tsx'

interface Props {
  onBack: () => void
  onCreate?: () => void
}

/** On a website nobody types words, ours included. So a page that asks for them can't be Stillmine. Every way here ends here. */
export default function Bring(props: Props) {
  const { site: web, extension } = useAroundWallet()
  if (web) return <NotTyped onBack={props.onBack} />
  // One click beside it, and half of what they typed would be gone.
  const { Instead } = extension ?? {}
  return Instead ? <Instead /> : <Typed {...props} />
}

function Typed({ onBack, onCreate }: Props) {
  const { wallet } = useAroundWallet()
  const network = useNetwork()
  const { online } = useAround()
  const typing = useTyped()
  const [accounts, setAccounts] = useState<Account[]>()
  const [owner, setOwner] = useState<string>()
  /** The wallet these words are a backup key of. */
  const [ours, setOurs] = useState<string>()
  const passkey = usePasskey()
  const [, go] = useLocation()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  /** They pressed "Use backup words". Any words work either way. */
  const [backup] = useState(() => window.history.state === 'backup')

  // Leaving wipes what was typed. Except into the next step, which seals it to the new passkey.
  useEffect(
    () => () => {
      if (wallet.get().phase !== 'checking-key') wallet.forget()
    },
    [wallet],
  )

  const find = async (e?: FormEvent) => {
    e?.preventDefault()
    const typed = readTyped(typing.text, true)
    typing.setLeft(true)
    if (!online || (typed.is !== 'words' && typed.is !== 'secret')) return
    setBusy(true)
    setProblem(undefined)
    try {
      // 24 words can be an old wallet's, or our own backup words. They look the same, so both are asked.
      const [all, found] = await Promise.all([
        wallet.bring(network, typed),
        typed.is === 'words' ? wallet.whose(network, typed.words) : undefined,
      ])
      if (found?.done) {
        setBusy(false)
        return setOurs(found.owner)
      }
      const xlm = (a: Account) => toUnits(a.coins.find((c) => c.id === 'native')?.amount ?? '0')
      all.sort((a, b) => (xlm(a) < xlm(b) ? 1 : -1))
      setAccounts(all)
      if (all.length === 1) setOwner(all[0]?.address)
    } catch {
      setProblem(t`Couldn’t reach Stellar. Try again.`)
    }
    setBusy(false)
  }

  if (ours)
    return (
      <NewKey
        title={t`Found your wallet`}
        owner={ours}
        busy={!!passkey.busy}
        problem={online ? passkey.problem : offline()}
        onBack={() => setOurs(undefined)}
        ask={passkey.ask}
        onReady={(fresh) =>
          passkey.ask('new-key', async () => {
            await wallet.restore(fresh)
            go('/', { replace: true })
          })
        }
      />
    )
  if (owner)
    return (
      <Changes
        key={owner}
        owner={owner}
        words={typing.typed.is === 'words'}
        others={(accounts ?? []).filter((a) => a.address !== owner && a.oldKey).map((a) => a.address)}
        onBack={() => {
          setOwner(undefined)
          if (accounts?.length === 1) setAccounts(undefined)
        }}
      />
    )
  if (accounts && !accounts.length)
    return (
      <Scene step="none" title={t`No wallet found`} onBack={() => setAccounts(undefined)}>
        <p className="sc-say">
          {NETWORKS[network].friendbot && `${t`You’re on Testnet, so only what’s there shows.`} `}
          {typing.typed.is === 'secret'
            ? t`Nobody has sent anything to this key’s address.`
            : t`Know there’s one? Use its secret key. It starts with S.`}
        </p>
        <div className="sc-foot">
          <Button onClick={() => setAccounts(undefined)}>{t`Try something else`}</Button>
          {onCreate && <TextButton onClick={onCreate}>{t`Create a new wallet`}</TextButton>}
        </div>
      </Scene>
    )
  if (accounts) {
    const most = Math.max(...accounts.map((a) => seen(a.coins).length))
    return (
      <Scene step="which" title={t`Which address?`} onBack={() => setAccounts(undefined)}>
        <p className="sc-say">
          <Trans>You can bring in the others later.</Trans>
        </p>
        <ul className="sc-list wl-whole-lines">
          {accounts.map((a) => (
            <li key={a.address}>
              <button type="button" className="sc-row" onClick={() => setOwner(a.address)}>
                <Stack coins={a.coins} room={most} />
                <span className="wl-name">
                  {short(a.address)}
                  <small>
                    {holds(a)}
                    {!a.oldKey && ` · ${t`Old key already off`}`}
                  </small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Scene>
    )
  }

  const missing = typedProblem(typing.typed)
  return (
    <Scene
      step="type"
      title={backup ? t`Use your backup words` : t`Use your Stellar address`}
      onBack={onBack}
    >
      <p className="sc-say">
        {backup ? t`Type all 24, in order.` : t`Type its 12 or 24 words, or its secret key.`}
      </p>
      <form onSubmit={find} className="contents" autoComplete="off">
        <WordsField of={typing} wrong={online ? problem : offline()} backup={backup} onEnter={find}>
          <p>
            {/^\s*s[a-z2-7]{20}/i.test(typing.text)
              ? t`It never leaves this device.`
              : t`They never leave this device.`}
          </p>
        </WordsField>
        <div className="sc-foot">
          <Button type="submit" busy={busy} disabled={!!missing || !online}>
            {busy ? t`Looking` : (missing?.button ?? (problem ? t`Try again` : t`Continue`))}
          </Button>
          {/* Another wallet can sign for it, and then nobody types a thing. Only a website can ask it. */}
          {!backup && (
            <a href={`${site}/app/connect`} target="_blank" rel="noreferrer" className="wl-text">
              {t`Connect my wallet instead`}
            </a>
          )}
        </div>
      </form>
    </Scene>
  )
}

const holds = ({ coins }: Account) => {
  const others = coins.filter((c) => c.id !== 'native' && Number(c.amount) > 0)
  const xlm = ltr(`${brief(coins.find((c) => c.id === 'native')?.amount ?? '0')} XLM`)
  if (!others.length) return xlm
  return listed([
    xlm,
    others[0] && others.length === 1
      ? sum(others[0].amount, others[0].id)
      : plural(others.length, { one: '# other coin', other: '# other coins' }),
  ])
}

/** Looking again can't change these. */
const CANT: Found['stop'][] = ['off', 'limits', 'makes-a-coin']

export function Changes({
  owner,
  words,
  by,
  others,
  onBack,
}: {
  owner: string
  /** Its words were typed here. Otherwise a key was, or it's still in the wallet they connected. */
  words: boolean
  by?: Connected['by']
  /** The other addresses the same words still open. */
  others: string[]
  onBack: () => void
}) {
  const { wallet } = useAroundWallet()
  const network = useNetwork()
  const { online } = useAround()
  const { busy, problem, ask, say } = usePasskey()
  const [turn, setTurn] = useState(0)
  const [found, setFound] = useState<Found | 'looking' | 'silent'>('looking')
  // biome-ignore lint/correctness/useExhaustiveDependencies: each turn looks again
  useEffect(() => {
    let here = true
    setFound('looking')
    wallet.look(owner).then(
      (f) => here && setFound(f),
      () => here && setFound('silent'),
    )
    return () => {
      here = false
    }
  }, [wallet, owner, turn])
  const again = () => setTurn((n) => n + 1)
  const open = () =>
    void ask('open', async () => {
      const is = await wallet.open(network)
      if (is === 'unfinished') say(t`That wallet was never finished. Finish it where you started.`)
      if (is === 'none') say(t`That passkey is for another wallet. Try the one you made for this address.`)
    })
  const its = { above: short(owner), held: <MoneyAt network={network} owner={owner} /> }

  if (found === 'looking') return <Looking its={its} onBack={onBack} />
  if (found === 'silent')
    return (
      <Scene state="not-yet" {...its} onBack={onBack}>
        <Title className="sc-title">{t`Couldn’t check everything`}</Title>
        <p className="sc-say">
          {online
            ? t`Some answers never came. Nothing has changed.`
            : t`You’re offline. Nothing has changed.`}
        </p>
        <div className="sc-foot">
          <Button onClick={again}>{t`Look again`}</Button>
        </div>
      </Scene>
    )
  if (found.stop)
    return (
      <Scene {...(found.stop !== 'safe' && { state: 'not-yet' })} {...its} onBack={onBack}>
        <Title className="sc-title">{STOP[found.stop].title}</Title>
        <p className="sc-say">
          {found.shared
            ? t`${found.shared} is on for this address. Turn it off there, then come back.`
            : STOP[found.stop].text}
        </p>
        <div className="sc-foot">
          <Wrong>{problem}</Wrong>
          {found.stop === 'safe' ? (
            <Button busy={!!busy} onClick={open}>
              {!busy && <FaceId size={22} />} {t`Open it with my passkey`}
            </Button>
          ) : CANT.includes(found.stop) ? (
            <Button onClick={onBack}>{by ? t`Go back` : t`Use another address`}</Button>
          ) : (
            <Button onClick={again}>{t`Look again`}</Button>
          )}
          {found.stop === 'off' && (
            <TextButton busy={!!busy} onClick={open}>
              {t`Open it with my passkey`}
            </TextButton>
          )}
        </div>
      </Scene>
    )
  if (found.missing > 0n)
    return (
      <Scene state="not-yet" {...its} onBack={onBack}>
        <Title className="sc-title">{t`Send it ${ltr(`${exact(found.missing)} XLM`)} more`}</Title>
        <p className="sc-say">
          <Trans>It’s set aside, and stays yours.</Trans>
        </p>
        <div className="sc-foot">
          <CopyButton text={owner} />
          <TextButton onClick={again}>{t`Look again`}</TextButton>
        </div>
      </Scene>
    )
  return (
    <Agree
      found={found}
      words={words}
      by={by}
      others={others}
      its={its}
      onBack={onBack}
      busy={!!busy}
      problem={problem}
      onAgree={(what) =>
        ask('protect', async () => {
          wallet.agree(owner, what)
          await wallet.create(network)
        })
      }
    />
  )
}

type Its = { above: string; held: ReactNode }

function Looking({ its, onBack }: { its: Its; onBack: () => void }) {
  const slow = useWaited(TIME.slow)
  return (
    <Scene state="not-yet" {...its} onBack={onBack}>
      <Title className="sc-title">{t`Looking at your address`}</Title>
      <p className="sc-say" role="status">
        {slow
          ? t`Still reading. A busy address takes longer.`
          : t`Everything it signed in half a year. Nothing changes yet.`}
      </p>
      <div className="sc-facts" aria-hidden="true">
        {[96, 80, 112, 72, 88, 104].map((w) => (
          <span key={w}>
            <span className="ghost my-0.5 h-4" style={{ width: w }} />
            <span className="ghost my-0.5 h-4" style={{ width: w + 28 }} />
          </span>
        ))}
      </div>
    </Scene>
  )
}

interface Held {
  id: string
  code?: string
  amount: string
}
/** Which coins are there, at a glance. */
const seen = (coins: Held[]) => coins.filter((c) => c.id === 'native' || Number(c.amount) > 0).slice(0, 3)
/** `room`: for this many coins, so the words beside a list of them start in one place. */
const Stack = ({ coins, room = 0 }: { coins: Held[]; room?: number }) => {
  return (
    <span className="wl-stack" style={{ minWidth: room && 16 + room * 28 }} aria-hidden="true">
      {seen(coins).map((c) => (
        <Logo key={c.id} id={c.id} code={codeOf(c.id)} />
      ))}
    </span>
  )
}

const list = (all: string[], most = 2) => {
  const shown = all.length > most + 1 ? all.slice(0, most) : all
  const rest = all.length - shown.length
  return listed(rest ? [...shown, plural(rest, { one: '# more', other: '# more' })] : shown)
}
/** An amount and its coin, never on two lines. */
const sum = (amount: string, id: string) => ltr(`${brief(amount)}\u00a0${codeOf(id)}`)
const codeOf = (id: string) => (id === 'native' ? 'XLM' : (id.split(':')[0] ?? id))
const worth = (p: Found['pools'][number]) => listed(p.coins.map((c, i) => sum(p.worth[i] ?? '0', c)))

const inside = (p: Place) =>
  p.of === 'coin'
    ? p.code
      ? t`${p.code} that lives in an app (${short(p.contract)})`
      : t`A coin that lives in an app (${short(p.contract)})`
    : p.of === 'owes'
      ? t`A loan in ${p.name ?? short(p.contract)}`
      : t`Money in ${p.name ?? short(p.contract)}`

/** Everything that will happen, before anything does. */
function Agree({
  found: f,
  words,
  by,
  others,
  its,
  onBack,
  onAgree,
  busy,
  problem,
}: {
  found: Found
  words: boolean
  by?: Connected['by']
  others: string[]
  its: Its
  onBack: () => void
  onAgree: (what: { dollars: boolean; leave: string[] }) => void
  busy: boolean
  problem?: string
}) {
  const [dollars, setDollars] = useState(f.dollars === 'fits')
  const [out, setOut] = useState(true)
  const taken = f.permissions.filter((p) => !p.stays)
  const kept = f.permissions.filter((p) => p.stays)
  const ready = f.waiting.filter((w) => w.ready)
  const freezes = f.coins.filter((c) => c.freezes && Number(c.amount) > 0)
  const late = f.waiting.filter((w) => !w.ready)
  /** What the new key can't move. It isn't lost: leaving Stillmine turns the old key back on. */
  const behind = [
    ...(f.left.length ? [t`${list(f.left.map((c) => c.code))} (we can hold ${MOST_COINS} coins)`] : []),
    ...f.places.map(inside),
  ]
  const opens = new Set([...f.signsFor, ...others]).size
  /** What they have to do or know before they say yes. */
  const first = [
    ...(behind.length
      ? [{ title: t`Move these out first`, text: t`Afterwards you can’t.`, all: behind }]
      : []),
    ...(late.length
      ? [
          {
            title: t`Not ready yet. Wait, or leave it behind`,
            all: late.map((w) => t`${sum(w.amount, w.coin)} sent to you`),
          },
        ]
      : []),
    ...(kept.length
      ? [{ title: t`We can’t end these. Move the coin to stop them`, all: kept.map(canTake) }]
      : []),
    ...(opens
      ? [
          {
            title: words ? t`Keep your old words` : t`Keep your old key`,
            text: words
              ? plural(opens, {
                  one: 'They still open # other address.',
                  other: 'They still open # other addresses.',
                })
              : plural(opens, {
                  one: 'It still opens # other address.',
                  other: 'It still opens # other addresses.',
                }),
            all: [],
          },
        ]
      : []),
  ] as { title: string; text?: string; all: string[] }[]
  const aside = ltr(`${exact(SET_ASIDE + (dollars ? RESERVE.each : 0n))} XLM`)
  const leave = out ? f.pools.map((p) => p.id) : []
  const { end, seen: whole, down } = useWhole()
  const test = NETWORKS[useNetwork()].friendbot
  const facts: [string, string][] = [
    [t`Same address`, t`Nobody has to be told`],
    [t`Your money stays put`, t`Nothing is moved`],
    f.cost > 0n
      ? [t`Up to ${ltr(`${exact(f.cost)} XLM`)}`, t`To put it in order first`]
      : [t`We pay the fee`, t`It costs you nothing`],
    [t`${aside} set aside`, t`Still yours`],
    words ? [t`The old words stop`, t`For this address`] : [t`The old key stops`, t`For good`],
    [t`You can leave later`, t`With a new key`],
  ]
  const lines: [string, string][] = [
    ...(f.offers.length
      ? [[t`Open offers`, plural(f.offers.length, { one: '# cancelled', other: '# cancelled' })] as const]
      : []),
    ...(taken.length
      ? [[t`Old permissions`, plural(taken.length, { one: '# ended', other: '# ended' })] as const]
      : []),
    ...(ready.length
      ? [[t`Waiting for you`, t`${list(ready.map((w) => sum(w.amount, w.coin)))}, picked up`] as const]
      : []),
    ...(test
      ? [[NETWORKS.mainnet.name, words ? t`Old words still work` : t`Old key still works`] as const]
      : []),
  ].map(([a, b]) => [a, b])

  return (
    <Scene state="not-yet" {...its} onBack={busy ? undefined : onBack}>
      <Title className="sc-title">{words ? t`Turn your old words off?` : t`Turn your old key off?`}</Title>
      <div className="sc-facts">
        {facts.map(([what, more]) => (
          <span key={what}>
            <b>{what}</b>
            <span>{more}</span>
          </span>
        ))}
      </div>
      {!!first.length && (
        <div className="wl-note wl-todo">
          {first.map(({ title, text, all }) => (
            <section key={title}>
              <h2>{title}</h2>
              {text && <p>{text}</p>}
              {!!all.length && (
                <ul>
                  {all.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}
      {by && <WillAsk by={by} asks={asksOf(f, leave.length)} />}
      <p className="sc-say">
        <Trans>Money in other apps? Take it out first. That needs your old key.</Trans>
      </p>
      <dl className="sc-lines">
        {lines.map(([a, b]) => (
          <div key={a}>
            <dt>{a}</dt>
            <dd>{b}</dd>
          </div>
        ))}
      </dl>
      {!!taken.length && (
        <details className="wl-more">
          <summary>
            <ChevronRight size={16} />
            <Trans>Who can take your coins today</Trans>
          </summary>
          <ul>
            {taken.map((p) => (
              <li key={[p.contract, p.to, p.of, p.item].join()}>{canTake(p)}</li>
            ))}
          </ul>
        </details>
      )}
      {f.dollars === 'fits' && (
        <Choice
          on={dollars}
          onChange={setDollars}
          title={t`Accept digital dollars`}
          note={t`USDC. Half an XLM of that`}
        />
      )}
      {!!f.pools.length && (
        <Choice
          on={out}
          onChange={setOut}
          title={t`Take my pool money out`}
          note={`${list(f.pools.map(worth))}. ${out ? t`Only possible now` : t`Stuck there while you’re here`}`}
        />
      )}
      <details className="wl-more">
        <summary>
          <ChevronRight size={16} />
          <Trans>More to know</Trans>
        </summary>
        <ul>
          <li>
            <Trans>Your key becomes quantum-safe. Stellar’s own network isn’t yet.</Trans>
          </li>
          {!opens && words && (
            <li>
              <Trans>Your old words still open any other address made from them. Keep them safe.</Trans>
            </li>
          )}
          {!!freezes.length && (
            <li>
              <Trans>
                Whoever makes {list(freezes.map((c) => c.code))} can freeze it or take it back, before and
                after this.
              </Trans>
            </li>
          )}
          <li>
            <Trans>
              Checked back to {day(f.since.signed)} for what it signed, and {day(f.since.sent)} for what
              others sent.
            </Trans>
          </li>
        </ul>
      </details>
      <span ref={end} />
      <div className="sc-foot">
        <Wrong>{problem}</Wrong>
        {whole ? (
          <Button busy={busy} onClick={() => onAgree({ dollars, leave })}>
            {!busy && <FaceId size={22} />} {t`Turn it off`}
          </Button>
        ) : (
          <SeeRest onClick={down} />
        )}
        <TextButton disabled={busy} onClick={onBack}>{t`Not now`}</TextButton>
      </div>
    </Scene>
  )
}

/** Their wallet shows every one of these the same way, so what each does is said here, before the first. */
const WillAsk = ({ by, asks }: { by: Connected['by']; asks: ReturnType<typeof asksOf> }) => (
  <>
    <h2 className="sc-head">
      {plural(asks.tidy + asks.ends + asks.allow + asks.off, {
        one: `${by.name} will ask you # time`,
        other: `${by.name} will ask you # times`,
      })}
    </h2>
    <ol className="sc-asks">
      {Array.from({ length: asks.tidy }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: they never change places
        <li key={`tidy ${i}`}>{t`Put your address in order`}</li>
      ))}
      {!!asks.ends && (
        <li>
          {plural(asks.ends, { one: 'End an old permission', other: 'End # old permissions, one by one' })}
        </li>
      )}
      <li>{t`Let your new key look after this address`}</li>
      <li>{t`Switch the old key off. It may warn you about this one`}</li>
    </ol>
    <p className="sc-say">
      <Trans>They look alike there. If it ever asks for something else, say no.</Trans>{' '}
      {by.phone && t`Stay in ${by.name} until the last one.`}
    </p>
  </>
)

const Choice = ({
  on,
  onChange,
  title,
  note,
}: {
  on: boolean
  onChange: (on: boolean) => void
  title: string
  note: string
}) => (
  <label className="wl-choice">
    <span>
      {title}
      <small>{note}</small>
    </span>
    <input
      type="checkbox"
      role="switch"
      aria-checked={on}
      checked={on}
      onChange={(e) => onChange(e.target.checked)}
    />
  </label>
)
