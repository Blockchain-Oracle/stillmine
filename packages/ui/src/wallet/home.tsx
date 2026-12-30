/**
 * Home: what they have, and the line that says who made it go up or down. Then the four things to do with it, how it's
 * split, what they keep an eye on, and what moved today. Someone who came to look is done without pressing anything.
 */
import { plural, t } from '@lingui/core/macro'
import { inNetwork } from '@stillmine/core/prefs'
import { activity } from '@stillmine/core/read/activity'
import type { Arrival } from '@stillmine/core/read/arrivals'
import type { Home as HomeData } from '@stillmine/core/read/home'
import type { Line } from '@stillmine/core/read/moves'
import type { Span } from '@stillmine/core/read/price'
import { locale, ltr, percent } from '@stillmine/core/say'
import { type CSSProperties, type ReactNode, type RefObject, Suspense, useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { Down, Eye, EyeOff, Plus, Swap, Up } from '../icons/bold.tsx'
import { Help } from '../icons/bold-market.tsx'
import { Picture } from '../icons/bold-more.tsx'
import type { Icon } from '../icons/few.tsx'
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
import { Face } from './face.tsx'
import { Title, Top, useKept, useOpen, useReadTo, useWide } from './frame.tsx'
import { useLanding } from './landing.ts'
import { later } from './later.tsx'
import { BalanceLine, type Touch } from './line.tsx'
import { Mine } from './mine.tsx'
import { Movers } from './movers.tsx'
import { Name } from './name.tsx'
import { HomeNeeds, useNeeds } from './need.tsx'
import { NetworkSwitch, type Over, shutSays } from './network.tsx'
import { type Mark, SAID, spansOf, useOverTime } from './over-time.ts'
import { Again, brief, Change, fromWhom, offline, Unread } from './pieces.tsx'
import { Rows } from './rows.tsx'
import { useStays } from './scene.tsx'
import { useStarts } from './starts.ts'
import { seenIt, useShown } from './tour/seen.ts'
import { From, Watchlist } from './watch.tsx'

/** Shown once, and never again after that, so its code comes when it's needed. */
const Tour = later(withWords(() => import('./tour/index.tsx').then((m) => m.default), laterWords))

const NOBODY: Mark[] = []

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
  const { every, there, mine, total, above, waits, whole } = useBalance(now, failed)
  const past = useOverTime({ home: now, every, there: whole ? there : undefined, span })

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
  const shown = every?.filter((h) => !isAway(h.id)).sort((a, b) => (b.usd ?? -1) - (a.usd ?? -1))

  const all = activity(actions, now?.history?.rows ?? [], { now: around.now, guard })
  // Without every price the amount is in XLM, and a line in dollars would be about something else.
  const line = shut || total === undefined ? undefined : past.shown?.line
  const acts = !wiped && (
    <Acts empty={empty} cannot={!now || !around.online || !!ask?.cut} wide={wide} away={!!shut} />
  )
  const spans = empty ? [] : spansOf(past.moves)
  const { title } = shutSays()
  const says = useTold(touch, line, past.shown?.span ?? span)

  return (
    <main
      ref={page}
      className="sc hm ho"
      data-lit={safe ? 'on' : 'off'}
      data-already={already || undefined}
      data-turns={!!over.from || undefined}
      data-shut={shut}
      style={over.from}
    >
      <Top page={page}>{shut ? <Name className="hm-shut" /> : top}</Top>
      <div className="sc-field">
        <span className="sc-light" aria-hidden="true" />
        <div className="hm-top">
          <div>
            <div className="hm-side">
              <NetworkSwitch now={over.on} onPress={over.press} />
              {!shut && above && <p className="hm-label">{above}</p>}
            </div>
            <div className="hm-has" data-away={!!shut || undefined}>
              <Big
                usd={touch?.value ?? total}
                {...{ failed, loading: !every || waits }}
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
              <p role={news ? 'alert' : undefined} className={empty && !wiped ? 'hm-first' : undefined}>
                {shut ? null : news && !touch ? (
                  <Landed of={news} />
                ) : empty && !wiped ? (
                  <span>{t`Your first money shows here the moment it lands.`}</span>
                ) : (
                  says
                )}
                {!shut && !says && !news && loading && <span className="ghost" />}
              </p>
              {!shut && !empty && !failed && <Eyes />}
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
            <Two
              wide={wide}
              first={
                !empty && (
                  <Mine
                    {...{ every, shown, there, mine }}
                    prices={now?.prices}
                    away={every?.filter((h) => isAway(h.id)) ?? []}
                  />
                )
              }
              watch={<Watchlist />}
              rest={
                <>
                  <Movers />
                  <More />
                </>
              }
            />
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
/** Hides every amount in the wallet, or shows them again. */
function Eyes() {
  const { wallet } = useAroundWallet()
  const { hidden } = useWallet().prefs
  return (
    <button
      type="button"
      className="hm-eye"
      aria-label={hidden ? t`Show amounts` : t`Hide amounts`}
      onClick={() => void wallet.prefer({ hidden: !hidden })}
    >
      {hidden ? <EyeOff size={22} /> : <Eye size={22} />}
    </button>
  )
}

/** A phone has them under each other. A computer has what they keep an eye on beside the rest. */
const Two = ({
  wide,
  first,
  watch,
  rest,
}: {
  wide: boolean
  first: ReactNode
  watch: ReactNode
  rest: ReactNode
}) =>
  wide ? (
    <div className="hm-two">
      <div>
        {first}
        {rest}
      </div>
      <div>{watch}</div>
    </div>
  ) : (
    <>
      {first}
      {watch}
      {rest}
    </>
  )

/** What else they may have come for, and where the prices are from. */
function More() {
  const open = useOpen()
  const { place } = useSaved()
  const all: [name: string, Icon: Icon, to: string][] = [
    [t`Add a coin`, Plus, '/protection/coin'],
    [t`Add a collectible`, Picture, '/items/find'],
    [t`Help`, Help, '/settings/about'],
  ]
  return (
    <section aria-label={t`More`}>
      <ul className="hm-more">
        {all.map(([name, Icon, to]) => (
          <li key={to}>
            <button type="button" onClick={() => open(to)}>
              <Icon size={22} />
              {name}
            </button>
          </li>
        ))}
      </ul>
      {place.friendbot && <From />}
    </section>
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

/** The four things to do. With nothing here yet, money has to come first, and the ones that need some say so. */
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
  const start = useStarts()
  const waits = empty ? t`Add money first` : undefined
  const add = t({ message: 'Add money', context: 'One or two short words, under a round button' })
  const pay: Act = [t`Pay`, Up, () => start('pay'), !empty, cannot && !empty, 'pay', waits]
  const paid: Act = [t`Get paid`, Down, () => start('paid'), false, false, 'paid']
  const swap: Act = [t`Swap`, Swap, () => start('swap'), false, cannot && !empty, 'swap', waits]
  const more: Act = [add, Plus, () => start('add'), empty]
  return <Round {...{ wide, away }} acts={empty ? [more, paid, swap, pay] : [pay, paid, swap, more]} />
}
