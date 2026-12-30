/**
 * Home: what they have, and the line that says who made it go up or down. Then the four things to do with it, what
 * they hold, and the people they paid last. Someone who came to look is done without pressing anything.
 */
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { inNetwork } from '@stillmine/core/prefs'
import { activity } from '@stillmine/core/read/activity'
import type { Arrival } from '@stillmine/core/read/arrivals'
import { type Held as Coins, type Pooled, worth } from '@stillmine/core/read/holdings'
import type { Home as HomeData } from '@stillmine/core/read/home'
import type { Line } from '@stillmine/core/read/moves'
import type { Span } from '@stillmine/core/read/price'
import { locale, ltr, percent } from '@stillmine/core/say'
import { short } from '@stillmine/core/words'
import { type CSSProperties, type ReactNode, type RefObject, Suspense, useEffect, useState } from 'react'
import { Link, useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { Bridge, Down, Grown, Plus, Up } from '../icons/bold.tsx'
import { ChevronRight } from '../icons.tsx'
import { laterWords, withWords } from '../language.tsx'
import { Button } from '../parts.tsx'
import { useBalance } from './balance.tsx'
import { type Act, moment, Round, Spans, signed, useTeller } from './beside.tsx'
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
import { useItems } from './items.ts'
import { useLanding } from './landing.ts'
import { later } from './later.tsx'
import { BalanceLine, type Touch } from './line.tsx'
import { Name } from './name.tsx'
import { HomeNeeds, useNeeds } from './need.tsx'
import { NetworkSwitch, type Over, shutSays } from './network.tsx'
import { type Mark, SAID, spansOf, useLastPeople, useOverTime } from './over-time.ts'
import {
  Again,
  brief,
  Change,
  CoinLine,
  codeOf,
  fromWhom,
  Logo,
  offline,
  PoolLine,
  Unread,
  Waiting,
  Words,
} from './pieces.tsx'
import { Rows } from './rows.tsx'
import { useStays } from './scene.tsx'
import { seenIt, useShown } from './tour/seen.ts'

/** Their collectibles, and the people they know. They come a moment after Home, before anyone can press the word. */
export const Wall = later(withWords(() => import('./wall.tsx').then((m) => m.Wall), laterWords))
/** Shown once, and never again after that, so its code comes when it's needed. */
const Tour = later(withWords(() => import('./tour/index.tsx').then((m) => m.default), laterWords))
export const Everyone = later(withWords(() => import('./everyone.tsx').then((m) => m.Everyone), laterWords))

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
  const past = useOverTime({ home: now, every, span })
  const people = useLastPeople(past.moves, now?.prices)

  const needs = useNeeds(now, first)
  const { ask, due, unsure } = needs
  const { shut } = over
  const safe = !shut && (now ? now.opened && !now.oldKey && !unsure : isNew)
  const already = useStays(safe)
  // Once, after the money has landed and been read: it comes before the list that says it's news. Whatever they
  // answer, it won't come up by itself again.
  const round = !useShown()
  // Before anything is asked of them. Not while something is wrong, or their first money is still landing.
  const tour = round && free && quiet && !shut && !!now?.opened && !needs.warn && !ask && !unsure
  const ended = (saves?: boolean) => {
    seenIt()
    if (!needs.saved) void wallet.wordsAsked().then(() => saves && go('/backup'))
  }
  const asks = due && free && quiet && !q.isFetching && !round
  useEffect(() => {
    if (asks) void wallet.wordsAsked().then(() => go('/backup'))
  }, [asks, wallet, go])

  /** What they see of what they have, the most first. */
  const mine = every?.filter((h) => !isAway(h.id)).sort((a, b) => (b.usd ?? -1) - (a.usd ?? -1))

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
      data-shut={shut}
      style={over.from}
    >
      <div className="sc-field">
        <span className="sc-light" aria-hidden="true" />
        <header className="sc-top">{shut ? <Name className="hm-shut" /> : top}</header>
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
                  style={{ '--signs': title.length * 0.9 } as CSSProperties}
                >
                  {shut === 'closed' ? title : <span className="ghost" />}
                </p>
              )}
            </div>
            <div className="hm-gain">
              <p role={news ? 'alert' : undefined}>
                {shut ? null : news && !touch ? <Landed of={news} /> : says}
                {!shut && !says && !news && loading && <span className="ghost" />}
              </p>
              {!shut && !touch && !news && <Held of={mine} />}
              {!shut && !touch && <Lent of={there} onOpen={() => open('/earn')} />}
            </div>
          </div>
          {wide && acts}
        </div>
        <div className="hm-over">
          {shut === 'closed' && <Dawn of={owner} />}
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
            <HomeNeeds {...{ needs }} home={now} />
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
                  {mine?.map((h) => (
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
      {tour && (
        <Suspense>
          <Tour words={needs.saved} onEnd={ended} />
        </Suspense>
      )}
    </main>
  )
}
/** Under what they can use: what they lent, and what they owe. A press away from taking it out or paying it back. */
function Lent({ of, onOpen }: { of: Pooled[]; onOpen: () => void }) {
  const { money } = useMoney()
  const hide = useHide()
  const owes = (p: Pooled) => p.as === 'owed'
  const [lent, owed] = [of.filter((p) => !owes(p)), of.filter(owes)].map((l) =>
    l.length ? worth(l) : undefined,
  )
  const says = [
    lent !== undefined && t`${hide(money(lent))} lent`,
    owed !== undefined && t`${hide(money(-owed))} borrowed`,
  ].filter(Boolean)
  if (!says.length) return null
  return (
    <button type="button" className="hm-lent" onClick={onOpen}>
      <Grown size={16} />
      {says.join(' · ')}
    </button>
  )
}

/** The most logos that stand together. With more coins than that, the last place says how many more there are. */
const TOGETHER = 5
/** The coins it's made of, laid over each other. They're in the list below with their names, so nobody's read them twice. */
function Held({ of = [] }: { of: Coins[] | undefined }) {
  const held = of.filter((h) => Number(h.amount) > 0)
  const shown = held.length > TOGETHER ? held.slice(0, TOGETHER - 1) : held
  const more = held.length - shown.length
  if (!held.length) return null
  return (
    <span className="hm-held" aria-hidden="true">
      {shown.map((h, i) => (
        <span key={h.id} style={{ '--n': i } as CSSProperties}>
          <Logo id={h.id} code={h.code} />
        </span>
      ))}
      {more > 0 && <span style={{ '--n': shown.length } as CSSProperties}>{ltr(`+${more}`)}</span>}
    </span>
  )
}

/** Before Mainnet opens: their own face comes up behind the line as a sun does, in its colour, and stays halfway. */
const Dawn = ({ of }: { of: string }) => (
  <div className="hm-dawn" aria-hidden="true">
    <i />
    {['up', 'in the water'].map((where) => (
      <span key={where}>
        <span>
          <Face of={of} size={SUN} />
        </span>
      </span>
    ))}
  </div>
)
/** In pixels. */
const SUN = 212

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
export const xlmIn = (every: { id: string; amount: string }[] | undefined) =>
  brief(every?.find((h) => h.id === 'native')?.amount ?? '0')

/** The marks a language puts around an amount to say which way it runs. We say that ourselves. */
const MARKS = /[\u200e\u200f\u061c]/g
/** How wide a sign is, beside a digit. */
const wideOf = (sign: string) => (/[.,\s'’]/.test(sign) ? 0.42 : 1)
/** What they have in all. The last digits roll first, and under a finger it follows at once. */
export function Big({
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

/** Under the amount: what it gained in that time, or whoever they're touching and when that was. */
export function useTold(touch: Touch | undefined, line: Line | undefined, span: Span): ReactNode {
  const { money } = useMoney()
  const hide = useHide()
  const tell = useTeller()
  const about = (marks: Mark[]) => {
    const [m] = marks
    if (!m) return ''
    if (marks.length > 1) {
      const net = marks.reduce((sum, x) => sum + x.worth, 0)
      return `${plural(marks.length, { one: '# payment', other: '# payments' })}, ${signed(net, (n) => hide(money(n)))}`
    }
    return tell(m)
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
  // Less than a cent: then only how much of it that was says something. Amounts are cut, not rounded, and not every
  // currency has cents, so the written amount decides.
  const cents = money(Math.abs(gained)) !== money(0)
  const much =
    cents || !share ? (
      <>
        {cents ? signed(gained, (n) => hide(money(n))) : hide(money(0))} {ltr(share)}
      </>
    ) : (
      signed(gained, () => share.slice(1, -1))
    )
  return (
    <>
      {cents || share ? <Change by={gained}>{much}</Change> : <b>{much}</b>}
      <span>{SAID[span]}</span>
    </>
  )
}

/** Money that came while they were looking. The number rolls to it, and whoever sent it lands on the line. */
function Landed({ of: a }: { of: Arrival }) {
  const called = useCalled()
  return <b>{t`${ltr(`+${brief(a.amount)} ${a.code}`)} from ${fromWhom(a, called)}`}</b>
}

/** Closing what it opened is going back. */
const FROM_HOME = { state: { from: '/' } }

/** What starts from Home. A computer has Bridge in the row at the top, next to Swap. */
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
  const pay = () => [aboutMoney(id), go('/send')]
  const add = t({ message: 'Add money', context: 'One or two short words, under a round button' })
  const paid: Act = [t`Get paid`, Down, () => go('/receive', FROM_HOME), false, false, 'paid']
  const more: Act = [add, Plus, () => go('/add', FROM_HOME), empty]
  const pays: Act = [t`Pay`, Up, pay, !empty, cannot, 'pay']
  const bridge = () => go('/swap', { state: 'bridge' })
  const acts = wide
    ? empty
      ? [more, paid]
      : [pays, paid, more]
    : [pays, paid, [t`Bridge`, Bridge, bridge] satisfies Act, more]
  return <Round {...{ acts, wide, away }} />
}

type Listed = 'coins' | 'items' | 'people' | 'activity'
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
  // Asked for already, so they're there when the word is pressed.
  useItems(!empty && !loading)
  const words: (readonly [Listed, string])[] = [
    ['coins', t`Coins`],
    ['items', t`Collectibles`],
    // A phone has them as faces under this, and in its bar.
    ...(wide
      ? ([
          ['people', t`People`],
          ['activity', t`Activity`],
        ] as const)
      : []),
  ]
  const is = words.some(([w]) => w === seeing) ? seeing : 'coins'
  if (empty) return <p className="sc-say">{t`No money here yet. It shows the moment it lands.`}</p>
  return (
    <section aria-label={words.find(([w]) => w === is)?.[1]}>
      <Words name={t`What you have`} all={words} now={is} onPick={setSeeing} />
      {is === 'coins' ? (
        children
      ) : is === 'items' ? (
        <Suspense>
          <Wall />
        </Suspense>
      ) : is === 'people' ? (
        <Suspense>
          <Everyone />
        </Suspense>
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
      <li>
        <button type="button" onClick={() => open('/people')}>
          <span className="hm-all">
            <ChevronRight size={22} />
          </span>
          <b>{t`See all`}</b>
        </button>
      </li>
    </ul>
  )
}
