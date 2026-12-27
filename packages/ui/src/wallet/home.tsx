/**
 * Home: what they have, and the line that says who made it go up or down. Then the four things to do with it, what
 * they hold, and the people they paid last. Someone who came to look is done without pressing anything.
 */
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { inNetwork } from '@stillmine/core/prefs'
import { activity } from '@stillmine/core/read/activity'
import type { Arrival } from '@stillmine/core/read/arrivals'
import { worth } from '@stillmine/core/read/holdings'
import type { Home as HomeData } from '@stillmine/core/read/home'
import type { Line } from '@stillmine/core/read/moves'
import { SPANS, type Span } from '@stillmine/core/read/price'
import { day, locale, ltr, percent } from '@stillmine/core/say'
import { short } from '@stillmine/core/words'
import { type CSSProperties, type ReactNode, type RefObject, useEffect, useState } from 'react'
import { Link, useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { Bridge, Down, Plant, Plus, Swap, Up } from '../icons/bold.tsx'
import type { Icon } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { useBalance } from './balance.tsx'
import {
  ownOf,
  useAroundWallet,
  useCalled,
  useHide,
  useHome,
  useMoney,
  useSaved,
  useUnsaid,
  useWallet,
} from './bindings.tsx'
import { Digits, type Sign } from './digits.tsx'
import { aboutMoney } from './draft.ts'
import { Face } from './face.tsx'
import { Title, useKept, useOpen, useReadTo, useWide } from './frame.tsx'
import { ItemsGrid, useItems } from './items.tsx'
import { useLanding } from './landing.ts'
import { BalanceLine, type Touch } from './line.tsx'
import { HomeNeeds, useNeeds } from './need.tsx'
import { NetworkSwitch, type Over, shutSays } from './network.tsx'
import { type Mark, SAID, spansOf, useLastPeople, useOverTime } from './over-time.ts'
import {
  Again,
  brief,
  CoinLine,
  codeOf,
  fromWhom,
  offline,
  PoolLine,
  Unread,
  Waiting,
  Words,
} from './pieces.tsx'
import { Rows } from './rows.tsx'
import { useStays } from './scene.tsx'
import { inDrawer } from './swap/over.ts'

const NOBODY: Mark[] = []
/** What happened last, on a computer. The rest is on its own page. */
const LAST = 12

export function HomePage({
  seen,
  free,
  top,
  over,
  isNew,
}: {
  seen: RefObject<HomeData | undefined>
  /** Home is all they're looking at, so a question may come up. */
  free: boolean
  /** Whose wallet this is, and the way to the others. */
  top: ReactNode
  /** The switch, and whether they're looking at a network with nothing of theirs on it. */
  over: Over
  /** Stellar said it's quantum-safe a moment ago, so the colour that opened then stays. */
  isNew: boolean
}) {
  const q = useHome()
  const { actions, prefs } = useWallet()
  const { place, network, guard, owner } = useSaved()
  const { wallet } = useAroundWallet()
  const { money } = useMoney()
  const hide = useHide()
  const around = useAround()
  const [, go] = useLocation()
  const open = useOpen()
  const wide = useWide()
  const page = useReadTo()
  const { now, news, first, none: quiet } = useLanding(q.data, seen, ownOf(actions, guard))
  const [span, setSpan] = useKept<Span>('span', '1D')
  const [touch, setTouch] = useState<Touch>()

  const isAway = (id: string) => prefs.hiddenCoins.includes(inNetwork(network, id))
  const empty = !!now && !now.opened
  // A wallet here is on Stellar from its first second. Only Testnet ever forgets one: it starts over at times.
  const wiped = empty && !!place.friendbot
  const failed = !now && (q.isError || !around.online)
  const loading = !now && !failed
  const { every, there, total, above } = useBalance(now, failed)
  const past = useOverTime({ home: now, every, there, span })
  const people = useLastPeople(past.moves, now?.prices)

  const needs = useNeeds(now, first)
  const { ask, due, unsure } = needs
  const { shut } = over
  const safe = !shut && (now ? now.opened && !now.oldKey && !unsure : isNew)
  const already = useStays(safe)
  // Once, after the money has landed and been read: it comes before the list that says it's news. Whatever they
  // answer, it won't come up by itself again.
  const asks = due && free && quiet && !q.isFetching
  useEffect(() => {
    if (asks) void wallet.wordsAsked().then(() => go('/backup'))
  }, [asks, wallet, go])

  const all = activity(actions, now?.history?.rows ?? [], { now: around.now, guard })
  // Without every price the amount is in XLM, and a line in dollars would be about something else.
  const line = shut || total === undefined ? undefined : past.shown?.line
  const acts = !wiped && (
    <Acts empty={empty} cannot={!now || empty || !around.online || !!ask?.cut} wide={wide} away={!!shut} />
  )
  const spans = spansOf(past.moves)
  const { title } = shutSays()
  const says = useTold(touch, line, past.shown?.span ?? span)

  return (
    <main
      ref={page}
      className="sc hm"
      data-lit={safe ? 'on' : 'off'}
      data-already={already || undefined}
      data-turns={!!over.from || undefined}
      style={over.from}
    >
      <div className="sc-field">
        <span className="sc-light" aria-hidden="true" />
        <header className="sc-top">{shut ? <span className="sc-name hm-shut">Stillmine</span> : top}</header>
        <div className="hm-top">
          <div>
            <div className="hm-side">
              <NetworkSwitch now={over.on} onPress={over.press} />
              {!shut && above && <p className="hm-label">{above}</p>}
            </div>
            <div className="hm-has" data-away={!!shut || undefined}>
              <Big
                usd={touch?.value ?? total}
                {...{ failed, loading: !every }}
                still={!!touch}
                xlm={xlmIn(every)}
              />
              {shut && (
                <p
                  className="hm-big hm-shut"
                  role="status"
                  style={{ '--signs': title.length * 0.78 } as CSSProperties}
                >
                  {shut === 'closed' ? title : <span className="ghost" />}
                </p>
              )}
            </div>
            <p className="hm-gain" role={news ? 'alert' : undefined}>
              {shut ? null : news && !touch ? <Landed of={news} /> : says}
              {!shut && !says && !news && loading && <span className="ghost" />}
            </p>
          </div>
          {wide && acts}
        </div>
        <div className="hm-over">
          <BalanceLine
            {...{ line, marks: line ? past.marks : NOBODY, of: owner, onTouch: setTouch }}
            says={`${hide(money(touch?.value ?? total ?? 0))}. ${touch ? '' : SAID[span]}`}
          />
          {past.failed && now && !shut && (
            <div className="hm-again">
              <Again busy={past.busy} onClick={past.again}>{t`Couldn’t load the line.`}</Again>
            </div>
          )}
        </div>
        <Spans spans={shut ? [] : spans} span={span} onPick={(s) => [setSpan(s), setTouch(undefined)]} />
      </div>
      <div className="hm-body">
        <Title className="sr-only">{t`Home`}</Title>
        {!wide && !shut && acts}
        {shut ? (
          <Shut {...{ shut }} onBack={over.back} />
        ) : wiped ? (
          <>
            <h2 className="sc-title">{t`Testnet started over`}</h2>
            <p className="sc-say">{t`It does at times, and forgets everyone. Mainnet never does this.`}</p>
            <div className="sc-foot">
              <Button onClick={() => wallet.add(network)}>{t`Make a new wallet`}</Button>
            </div>
          </>
        ) : failed ? (
          <Unread online={around.online} busy={q.isFetching} onAgain={() => q.refetch()} />
        ) : (
          <>
            <HomeNeeds {...{ needs, first }} home={now} />
            {/* What's on its way is on nobody's line yet. */}
            {all.now.length > 0 && (
              <section aria-label={t`On its way`}>
                <Rows items={all.now} />
              </section>
            )}
            <Lists
              {...{ wide, empty, loading }}
              happened={all.months.flatMap((m) => m.items).slice(0, LAST)}
              fresh={news?.hashes}
              read={!!now?.history}
              busy={q.isFetching}
              onAgain={() => void q.refetch()}
            >
              {every ? (
                <ul>
                  {every
                    .filter((h) => !isAway(h.id))
                    .sort((a, b) => (b.usd ?? -1) - (a.usd ?? -1))
                    .map((h) => (
                      <li key={h.id} data-coin={h.id}>
                        <button type="button" className="sc-row" onClick={() => open(`/coin/${h.id}`)}>
                          <CoinLine of={h} day />
                        </button>
                      </li>
                    ))}
                  {there.map((p) => (
                    <li key={p.as + p.id}>
                      <button type="button" className="sc-row" onClick={() => open('/earn')}>
                        <PoolLine of={p} day={now?.prices[p.id]?.day} />
                      </button>
                    </li>
                  ))}
                  <Hidden of={every.filter((h) => isAway(h.id))} />
                </ul>
              ) : (
                <Waiting label={t`Loading your coins`} of={[124, 56, 88]} />
              )}
            </Lists>
            {!wide && people.length > 0 && <People all={people} />}
          </>
        )}
      </div>
    </main>
  )
}
/** A network with nothing of theirs on it: why, and the way back. The switch over it goes back too. */
function Shut({ shut, onBack }: { shut: NonNullable<Over['shut']>; onBack: () => void }) {
  const { online } = useAround()
  const unsaid = useUnsaid()
  return (
    <>
      <p className="sc-say hm-shut">
        {shut === 'closed'
          ? shutSays().why
          : !online
            ? offline()
            : unsaid
              ? t`Couldn’t reach our server. We keep trying.`
              : t`Asking whether Mainnet is open.`}
      </p>
      <div className="sc-foot">
        <Button quiet onClick={onBack}>{t`Back to Testnet`}</Button>
      </div>
    </>
  )
}
const xlmIn = (every: { id: string; amount: string }[] | undefined) =>
  brief(every?.find((h) => h.id === 'native')?.amount ?? '0')

/** The marks a language puts around an amount to say which way it runs. We say that ourselves. */
const MARKS = /[\u200e\u200f\u061c]/g
/** How wide a sign is, beside a digit. */
const wideOf = (sign: string) => (/[.,\s'’]/.test(sign) ? 0.42 : 1)
/** What they have in all. The last digits roll first, and under a finger it follows at once. */
function Big({
  usd,
  xlm,
  failed,
  loading,
  still,
}: {
  /** Missing when a price couldn't be read. Then the XLM themselves are shown. */
  usd: number | undefined
  xlm: string
  failed: boolean
  loading: boolean
  still: boolean
}) {
  const { money, parts } = useMoney()
  const { hidden } = useWallet().prefs
  if (failed) return <p className="hm-big">—</p>
  if (loading)
    return (
      <p className="hm-big" role="status" aria-label={t`Loading your balance`}>
        <span className="ghost" />
      </p>
    )
  if (hidden)
    return (
      <p className="hm-big">
        <span className="sr-only">{t`Hidden`}</span>
        <span aria-hidden="true">•••••</span>
      </p>
    )
  const signs: Sign[] = []
  if (usd === undefined) for (const is of `${xlm} XLM`) signs.push({ is, quiet: signs.length >= xlm.length })
  else {
    const { value, format } = parts(usd)
    const all = new Intl.NumberFormat(locale(), format as Intl.NumberFormatOptions).formatToParts(value)
    let after = false
    for (const { type, value: text } of all) {
      if (type === 'decimal') after = true
      for (const is of text.replace(MARKS, '')) signs.push({ is, quiet: after })
    }
  }
  const room = signs.reduce((n, s) => n + wideOf(s.is), 0)
  return (
    <p className="hm-big" style={{ '--signs': room } as CSSProperties}>
      <span className="sr-only">{usd === undefined ? `${xlm} XLM` : money(usd)}</span>
      <Digits {...{ signs, still }} />
    </p>
  )
}

/** "Today, 14:05", or the day alone where a day is less than a finger's width. */
function moment(at: number, span: Span) {
  const now = Date.now()
  const time = new Date(at).toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' })
  const midnight = new Date(now).setHours(0, 0, 0, 0)
  if (at >= midnight) return t`Today, ${time}`
  if (at >= midnight - 86_400_000) return t`Yesterday, ${time}`
  return span === '1W' ? `${day(at, 'short')}, ${time}` : day(at, 'long')
}
const signed = (usd: number, say: (usd: number) => string) =>
  ltr(`${usd < 0 ? '−' : '+'}${say(Math.abs(usd))}`)

/** Under the amount: what it gained in that time, or whoever they're touching and when that was. */
function useTold(touch: Touch | undefined, line: Line | undefined, span: Span): ReactNode {
  const { money } = useMoney()
  const hide = useHide()
  const called = useCalled()
  const of = (coin: string, amount: string) => ltr(`${hide(brief(amount))}\u00a0${codeOf(coin)}`)
  const about = (marks: Mark[]) => {
    const [m] = marks
    if (!m) return ''
    if (marks.length > 1) {
      const net = marks.reduce((sum, x) => sum + x.worth, 0)
      return `${plural(marks.length, { one: '# payment', other: '# payments' })}, ${signed(net, (n) => hide(money(n)))}`
    }
    if (m.gave) return t`Swapped ${of(m.gave.coin, m.gave.amount)} for ${of(m.coin, m.amount)}`
    const name = m.name ?? called(m.who ?? '')
    return m.worth < 0
      ? t`${ltr(`−${of(m.coin, m.amount)}`)} to ${name}`
      : t`${ltr(`+${of(m.coin, m.amount)}`)} from ${name}`
  }
  if (touch) {
    const said = about(touch.marks)
    return (
      <>
        {said && <b>{said}</b>}
        <span>{moment(touch.at, span)}</span>
      </>
    )
  }
  if (!line) return null
  const { gained, part } = line
  const share =
    part !== undefined && Math.abs(part) >= 5e-4
      ? `(${percent(Math.abs(part), Math.abs(part) < 0.1 ? 1 : 0)})`
      : ''
  // Less than a cent: then only how much of it that was says something.
  const cents = Math.abs(gained) >= 0.005
  return (
    <>
      <b>
        {cents || !share ? (
          <>
            {cents ? signed(gained, (n) => hide(money(n))) : hide(money(0))} {ltr(share)}
          </>
        ) : (
          signed(gained, () => share.slice(1, -1))
        )}
      </b>
      <span>{SAID[span]}</span>
    </>
  )
}

/** Money that came while they were looking. The number rolls to it, and whoever sent it lands on the line. */
function Landed({ of: a }: { of: Arrival }) {
  const called = useCalled()
  return <b>{t`${ltr(`+${brief(a.amount)} ${a.code}`)} from ${fromWhom(a, called)}`}</b>
}

/** Only as far back as there's something to see. A wallet from today has one picture of it, and needs no choice. */
function Spans({ spans, span, onPick }: { spans: readonly Span[]; span: Span; onPick: (s: Span) => void }) {
  if (spans.length < 2) return <div className="hm-spans" />
  return (
    <div
      className="hm-spans"
      role="radiogroup"
      aria-label={t`How far back`}
      style={{ '--n': spans.length, '--now': Math.max(0, spans.indexOf(span)) } as CSSProperties}
    >
      <i />
      {SPANS.filter((s) => spans.includes(s)).map((s) => (
        // biome-ignore lint/a11y/useSemanticElements: a pill slides under them, and the phone's app draws them too
        <button key={s} type="button" role="radio" aria-checked={s === span} onClick={() => onPick(s)}>
          {s}
        </button>
      ))}
    </div>
  )
}

/** Closing what it opened is going back. */
const FROM_HOME = { state: { from: '/' } }

/** A phone has Swap and Earn in its bar. A computer has no bar, so there they're two of the four. */
function Acts({
  empty,
  cannot,
  wide,
  away,
}: {
  empty: boolean
  cannot: boolean
  wide: boolean
  /** They're looking at a network with no wallet to do this with. Their room stays, so nothing moves. */
  away: boolean
}) {
  const { id } = useSaved()
  const [, go] = useLocation()
  const open = useOpen()
  const pay = () => [aboutMoney(id), go('/send')]
  const add = t({ message: 'Add money', context: 'One or two short words, under a round button' })
  const acts: [name: string, Icon: Icon, press: () => void, main?: boolean, disabled?: boolean][] = !wide
    ? [
        [t`Pay`, Up, pay, !empty, cannot],
        [t`Get paid`, Down, () => go('/receive', FROM_HOME)],
        [t`Bridge`, Bridge, () => go(inDrawer ? '/swap' : '/add/from', { state: 'bridge' })],
        [add, Plus, () => go('/add'), empty],
      ]
    : empty
      ? [
          [add, Plus, () => go('/add'), true],
          [t`Get paid`, Down, () => go('/receive', FROM_HOME)],
        ]
      : [
          [t`Pay`, Up, pay, true, cannot],
          [t`Get paid`, Down, () => go('/receive', FROM_HOME)],
          [t`Swap`, Swap, () => open('/swap')],
          [t`Earn`, Plant, () => open('/earn')],
        ]
  return (
    <div className="hm-acts" data-away={away || undefined}>
      {acts.map(([name, Icon, press, main, disabled]) => (
        <button key={name} type="button" data-main={main || undefined} disabled={disabled} onClick={press}>
          <span>
            <Icon size={wide ? 20 : 24} />
          </span>
          {name}
        </button>
      ))}
    </div>
  )
}

type Listed = 'coins' | 'items' | 'activity'
/** What they hold. Collectibles have their word only when there are any, and what happened when there's no bar for it. */
function Lists({
  wide,
  empty,
  loading,
  happened,
  fresh,
  read,
  busy,
  onAgain,
  children,
}: {
  wide: boolean
  empty: boolean
  loading: boolean
  happened: Parameters<typeof Rows>[0]['items']
  /** What landed while they were looking. */
  fresh: string[] | undefined
  /** The list of what happened has been read. */
  read: boolean
  busy: boolean
  onAgain: () => void
  children: ReactNode
}) {
  const [seeing, setSeeing] = useKept<Listed>('seeing', 'coins')
  const open = useOpen()
  const { data } = useItems(!empty && !loading)
  const words: (readonly [Listed, string])[] = [
    ['coins', t`Coins`],
    ...(data?.items.length ? ([['items', t`Collectibles`]] as const) : []),
    ...(wide ? ([['activity', t`Activity`]] as const) : []),
  ]
  const is = words.some(([w]) => w === seeing) ? seeing : 'coins'
  if (empty) return <p className="sc-say">{t`No money here yet. It shows the moment it lands.`}</p>
  return (
    <section aria-label={words.find(([w]) => w === is)?.[1]}>
      {words.length > 1 && <Words name={t`What you have`} all={words} now={is} onPick={setSeeing} />}
      {is === 'coins' ? (
        children
      ) : is === 'items' ? (
        <ItemsGrid />
      ) : read ? (
        <>
          <Rows
            items={happened}
            look={(i) => (i.from === 'stellar' && fresh?.includes(i.row.hash) ? 'wl-fresh' : '')}
          />
          <Link
            href="/activity"
            className="wl-text"
            onClick={(e) => [e.preventDefault(), open('/activity')]}
          >{t`See all`}</Link>
        </>
      ) : busy ? (
        <Waiting label={t`Loading your activity`} of={[132, 120, 126]} />
      ) : (
        <Again onClick={onAgain}>{t`Couldn’t load this.`}</Again>
      )}
    </section>
  )
}

/** Coins they put away. The total above still counts them. */
function Hidden({ of }: { of: Parameters<typeof worth>[0] }) {
  const { money } = useMoney()
  const hide = useHide()
  const open = useOpen()
  const usd = worth(of)
  if (!of.length) return null
  return (
    <li>
      <button type="button" className="wl-extra" onClick={() => open('/settings/hidden')}>
        <Trans>{of.length} hidden</Trans>
        <span>
          {!!usd && `· ${hide(money(usd))} `}· <u>{t`Show`}</u>
        </span>
      </button>
    </li>
  )
}

/** Paying the same people again is most of what a wallet is opened for. */
function People({ all }: { all: Mark[] }) {
  const open = useOpen()
  const hide = useHide()
  return (
    <ul className="hm-people" aria-label={t`People`}>
      {all.map((m) => (
        <li key={m.who}>
          <button type="button" onClick={() => open(`/people/${m.who}`)}>
            <Face of={m.who ?? ''} name={m.name} size={56} />
            <b>{m.name ?? short(m.who ?? '')}</b>
            <small data-tone={m.worth < 0 ? 'out' : 'in'}>
              {ltr(`${m.worth < 0 ? '−' : '+'}${hide(brief(m.amount))} ${codeOf(m.coin)}`)}
            </small>
          </button>
        </li>
      ))}
    </ul>
  )
}
