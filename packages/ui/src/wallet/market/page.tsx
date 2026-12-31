/**
 * A coin's own page. "Should I buy this, and if yes, do it": its price, everything that's known about it, and the way to
 * buy or sell it always in reach. It's the same page on both networks, and only what stands at the bottom changes.
 */
import { plural, t } from '@lingui/core/macro'
import type { Alert } from '@stillmine/core/alerts'
import { USDC } from '@stillmine/core/config'
import { isRunning } from '@stillmine/core/flow'
import { AGO, isSteady, moved } from '@stillmine/core/market'
import { ltr, percent } from '@stillmine/core/say'
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Redirect, useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { Bell, BellOn, Down, Seal, Swap, Up } from '../../icons/bold.tsx'
import { Dots, Share } from '../../icons/bold-coin.tsx'
import { Star, Starred } from '../../icons/bold-market.tsx'
import { useAlerts } from '../alerts.ts'
import { Back } from '../back.tsx'
import type { Act } from '../beside.tsx'
import {
  useHome,
  useMarket,
  useMoney,
  useSaved,
  useSeen,
  useStars,
  useStranger,
  useVisits,
  useWallet,
} from '../bindings.tsx'
import { writeDraft } from '../draft.ts'
import { lentAt } from '../earn/at.ts'
import { useEscape } from '../escape.ts'
import { keep, keeps, Title, Top, useBack, useKept, useOpen, useReadTo, useWide } from '../frame.tsx'
import { Note, note } from '../note.tsx'
import { markOf, useMoves } from '../over-time.ts'
import { NOTHING } from '../paid/asked.ts'
import { brief, codeOf, Logo } from '../pieces.tsx'
import { Sheet } from '../sheet.tsx'
import { useSlide } from '../slide.ts'
import { writeSwap } from '../swap/draft.ts'
import { NoPrices, ThingLogo } from '../thing.tsx'
import { nameOf } from '../thing-names.ts'
import { useAiming } from './aim.ts'
import { useMayAlert } from './alert.tsx'
import { useFacts } from './asks.ts'
import { Foot, Side } from './foot.tsx'
import { Graph, Still } from './graph.tsx'
import { Holders } from './holders.tsx'
import { Mine } from './mine.tsx'
import { More, useShare } from './more.tsx'
import { Overview } from './overview.tsx'
import { Safety } from './safety.tsx'
import { type Subject, useOwnFacts, useSubject } from './subject.ts'
import { weaves } from './tint.ts'
import type { Way } from './trade.tsx'
import { Trades } from './trades.tsx'
import { useTray } from './tray.ts'
import '../swap/swap.css'
import './page.css'

const TABS = ['overview', 'holders', 'trades', 'safety'] as const
type Tab = (typeof TABS)[number]
const NAMES: Record<Tab, () => string> = {
  overview: () => t`Overview`,
  holders: () => t`Holders`,
  trades: () => t`Trades`,
  safety: () => t`Safety`,
}
/** Read this far, the large price is out of sight, so it moves up beside the name. In pixels, on a phone and a computer. */
const PAST = [66, 140] as const
/** A name longer than this is written smaller beside three buttons. */
const LONG_NAME = 11
/** The hours of a day. The list brings them with it, so there's a line at once. */
const NONE: number[] = []

/** `top`: on a computer, whose wallet it is and the way to everything else. */
export function CoinPage({ id, top }: { id: string; top?: ReactNode }) {
  const { of, waits } = useSubject(id)
  const { data: home } = useHome()
  const { data: market } = useMarket()
  if (of) return <One key={of.it.id} of={of} top={top} />
  // Lumens have a page before the wallet has been opened on Stellar too.
  if (waits || !market || (!home && id === 'native')) return <Waits top={top} />
  return <Redirect to="/explore" replace />
}

function One({ of: subject, top: first }: { of: Subject; top: ReactNode }) {
  const { it, listed, priced, here, standIn, mine, copies } = subject
  const { id: owner, network } = useSaved()
  const { online } = useAround()
  const { data: home } = useHome()
  const { price } = useMoney()
  const [stars, press] = useStars()
  const { saw } = useSeen()
  const [at, go] = useLocation()
  const open = useOpen()
  const back = useBack('/explore')
  const wide = useWide()
  const page = useReadTo()
  const share = useShare(it)
  const [tab, setTab] = useKept<Tab>('tab', 'overview')
  const [drawer, setDrawer] = useState<'more' | 'mine'>()
  /** On a phone the foot is grown into this. On a computer it's always there. */
  const [trade, setTrade] = useState<Way>()
  const [way, setWay] = useState<Way>('buy')
  /** They're choosing a price to be told at, there or beside the graph. */
  const [alert, setAlert] = useState<{ edit?: Alert | undefined }>()
  const aim = useAiming()
  const { its: rings } = useAlerts(it.id)
  const set = useRef(rings)
  set.current = rings
  const mayAlert = useMayAlert()
  /** The last one they slid for, for as long as they're on this page. */
  const [made, setMade] = useState<string>()
  /** It's being approved or a place for it is being made, so it can't be closed. */
  const holds = useRef(false)
  const foot = useRef<HTMLElement>(null)
  const visits = useVisits()
  const stranger = useStranger()
  const { actions } = useWallet()
  useTray(page, foot, (!!trade || !!alert) && !wide)
  const [past, setPast] = useState(false)
  const kept = useFacts(it.id, listed)
  const own = useOwnFacts(it.id, !listed)
  const facts = listed ? kept.data : own
  const name = nameOf(it)
  const code = codeOf(here ?? it.on ?? it.code)
  const starred = stars.includes(it.id)
  /** What can only be looked at has no holders and no maker. */
  const tabs = listed && !!it.on
  const worth = mine && priced ? (Number(mine.units) / 1e7) * it.usd : 0

  const known = useRef(saw)
  known.current = saw
  useEffect(() => {
    if (listed) known.current(it.id)
  }, [it.id, listed])
  useEffect(() => {
    const el = page.current
    if (!el) return
    const read = () => setPast(el.scrollTop > (PAST[wide ? 1 : 0] as number))
    read()
    el.addEventListener('scroll', read, { passive: true })
    return () => el.removeEventListener('scroll', read)
  }, [page, wide])

  // Every swap it was part of stands on the line, where it happened.
  const moves = useMoves(here ? home : undefined).data
  const dots = useMemo(
    () =>
      (moves?.list ?? []).flatMap((m) => {
        const is = markOf(m, {})
        if (!is?.gave || (is.coin !== here && is.gave.coin !== here)) return []
        const bought = is.coin === here
        const [ours, theirs] = bought ? [is, is.gave] : [is.gave, is]
        const [a, b] = [ours, theirs].map((x) => ltr(`${brief(x.amount)} ${codeOf(x.coin)}`)) as [
          string,
          string,
        ]
        const way: 'bought' | 'sold' = bought ? 'bought' : 'sold'
        return [
          {
            id: is.id,
            at: is.at,
            way,
            says: bought ? t`You bought ${a} for ${b}` : t`You sold ${a} for ${b}`,
          },
        ]
      }),
    [moves, here],
  )

  const face = (plain: boolean) =>
    listed ? <ThingLogo of={it} plain={plain} mark={plain} /> : <Logo id={it.id} code={it.code} />
  const logo = face(false)
  const day = it.ago[AGO.indexOf('1D')] ?? undefined
  const by = it.thin ? undefined : moved(it, '1D')

  const tabsAt = useRef<HTMLDivElement>(null)
  const show = (to: Tab) => {
    setTab(to)
    const [el, box] = [tabsAt.current, page.current]
    if (!el || !box) return
    // Its first line is in sight, wherever the button for it was.
    const from = el.getBoundingClientRect().top - box.getBoundingClientRect().top
    if (from < 56 || from > box.clientHeight * 0.6)
      box.scrollTo({ top: box.scrollTop + from - (wide ? 90 : 70), behavior: 'smooth' })
  }
  const swap = () => {
    const gives = !!mine?.free
    writeSwap(owner, {
      ...(gives ? { give: here, into: undefined } : { into: here, give: undefined }),
      ...{ amount: '', giveAt: undefined, intoAt: undefined, onto: undefined },
    })
    open('/swap')
  }
  const going = actions.some((a) => a.id === made && isRunning(a))
  const onTrade = (to: Way) => {
    // Without a wallet here there's nothing to pay with. The page of that name leads to making one.
    if (visits) return open('/swap')
    setWay(to)
    if (!wide) setTrade(to)
  }
  /** A price nearly nobody trades at can be moved by one small trade, so nobody is told about those. */
  const rung = listed && priced && !it.thin
  const onAlert = rung
    ? () => {
        if (holds.current) return note(t`Keep this page open until it’s done`)
        if (!mayAlert()) return
        setTrade(undefined)
        setAlert({})
      }
    : undefined
  const onRing = useCallback((id: string) => {
    if (holds.current) return
    setTrade(undefined)
    setAlert({ edit: set.current.find((a) => a.id === id) })
  }, [])
  // The list beside it has a button for this too, and Settings a line for each that's set.
  const begins = useRef(onAlert)
  begins.current = onAlert
  // biome-ignore lint/correctness/useExhaustiveDependencies: each time they come to this page
  useEffect(() => {
    const { rings: asked } = keeps()
    if (!asked) return
    keep({ rings: undefined })
    if (typeof asked === 'string') onRing(asked)
    else begins.current?.()
  }, [at, onRing])
  const shut = () => {
    if (alert) return setAlert(undefined)
    if (holds.current) return note(t`Keep this page open until it’s done`)
    setTrade(undefined)
    // The app says how it ended, on whatever page they are by then.
    if (!going) return setMade(undefined)
    note(trade === 'sell' ? t`Selling goes on. We’ll tell you` : t`Buying goes on. We’ll tell you`)
  }
  // What this network doesn't have keeps its buttons, and each says why it waits.
  const not = here ? undefined : t`${code} isn’t on Testnet`
  const free = mine?.free ?? 0n
  const acts: Act[] = [
    [
      t`Pay`,
      Up,
      () => [writeDraft(owner, { coin: here as string, amount: '', item: undefined }), open('/send')],
      ...([false, false, undefined] as const),
      not ?? (free ? undefined : t`You don’t have any ${code}`),
    ],
    [
      t`Get paid`,
      Down,
      () => go('/receive', { state: { ...NOTHING, coin: here, from: at } }),
      ...([false, false, undefined] as const),
      not,
    ],
    [t`Swap`, Swap, swap, false, false, undefined, not],
    [t`More`, Dots, () => setDrawer('more')],
  ]
  const round = it.on && !stranger && (
    <div className="cp-acts">
      {acts.map(([name, Icon, press, , , , waits]) => (
        <button
          key={name}
          type="button"
          aria-disabled={!!waits || undefined}
          onClick={waits ? () => note(waits) : press}
        >
          <span>
            <Icon size={23} />
          </span>
          {name}
        </button>
      ))}
    </div>
  )
  const stands = {
    ...{ of: subject, name, code, worth, trade, way, made, holds, visits },
    ...{ onTrade, onWay: (to: Way) => [setWay(to), trade && setTrade(to)] },
    ...{ onMade: setMade, onShut: shut, onMine: () => setDrawer('mine') },
    onReal: copies && (() => open(`/coin/${copies.id}`)),
    ...{ aim, alert, onAlert },
  }
  const who = (
    <>
      {copies ? <span className="cp-fake">{logo}</span> : logo}
      <span className="cp-name">
        <Title className="" long={name.length > LONG_NAME}>
          {name}
        </Title>
        <small>
          <span>
            {it.on && it.id !== it.on
              ? t`${it.code} on Stellar`
              : name === it.code
                ? (it.by ?? it.code)
                : it.code}
            {it.on && it.by && <Seal size={15} />}
          </span>
          <span aria-hidden="true">
            {priced && price(it.usd)}{' '}
            {by !== undefined && Math.abs(by) >= 5e-4 && (
              <b data-way={by < 0 ? 'down' : 'up'}>{ltr(`${by < 0 ? '−' : '+'}${percent(Math.abs(by))}`)}</b>
            )}
          </span>
        </small>
      </span>
    </>
  )
  const trays = (!!trade || !!alert) && !wide
  useEscape(trays || alert ? shut : undefined)
  return (
    <main
      ref={page}
      className="sc cp"
      data-past={past || undefined}
      data-tray={trays || undefined}
      data-alert={!!alert || undefined}
      style={weaves(it.tint)}
    >
      {wide && <Top>{first}</Top>}
      <header className="cp-head">
        <Back onBack={trays ? shut : back} />
        {it.on ? (
          <button type="button" className="cp-who" onClick={() => show('safety')}>
            {who}
          </button>
        ) : (
          <div className="cp-who">{who}</div>
        )}
        {listed && (
          <button
            type="button"
            className="cp-tool cp-star"
            aria-pressed={starred}
            aria-label={t`Keep ${name} on my watchlist`}
            onClick={() => [
              press(it.id),
              note(starred ? t`Off your watchlist` : t`${name} is on your watchlist`),
            ]}
          >
            {starred ? <Starred size={23} /> : <Star size={23} />}
          </button>
        )}
        {onAlert && (
          <button
            type="button"
            className="cp-tool cp-bell"
            aria-label={
              rings.length
                ? plural(rings.length, {
                    one: '# price alert. Set another',
                    other: '# price alerts. Set another',
                  })
                : t`Tell me at a price`
            }
            onClick={() => !(alert && !alert.edit) && onAlert()}
          >
            {rings.length ? <BellOn size={23} /> : <Bell size={23} />}
          </button>
        )}
        <button type="button" className="cp-tool cp-share" aria-label={t`Share`} onClick={share}>
          <Share size={23} />
        </button>
      </header>
      <div className="cp-both">
        <div className="cp-main" data-fake={copies ? '' : undefined}>
          {copies && (
            <div className="cp-warns">
              <p>{t`This isn’t the ${it.code} from ${copies.by ?? ''}.`}</p>
              <button type="button" onClick={() => open(`/coin/${copies.id}`)}>{t`Open the real one`}</button>
            </div>
          )}
          {priced ? (
            <Graph
              {...{ id: it.id, name, usd: it.usd, day, dots, rings, onRing, aim }}
              ghost={face(true)}
              first={it.line ?? NONE}
              calm={!!it.on && it.id === it.on && it.on !== 'native'}
              steady={isSteady(it)}
              plain={!listed}
            />
          ) : (
            <p className="cp-none">
              {listed || it.by ? t`No price right now` : t`No price. It isn’t on the lists we check.`}
            </p>
          )}
          {!wide && round}
          {tabs && <Tabs of={tab} box={tabsAt} onPick={setTab} />}
          <div
            ref={tabs ? undefined : tabsAt}
            className="cp-panel"
            key={tabs ? tab : 'all'}
            {...(tabs && { role: 'tabpanel', 'aria-label': NAMES[tab]() })}
          >
            {!listed || (tabs && tab === 'safety') ? (
              <Safety
                {...{ of: it, facts }}
                copies={copies && { real: copies, onOpen: () => open(`/coin/${copies.id}`) }}
              />
            ) : !tabs || tab === 'overview' ? (
              <Overview
                {...{ of: it, facts, worth, standIn, wide }}
                onEarn={() =>
                  it.rate?.how === 'lent' ? open(`/way/${lentAt(network, it.id)}`) : onTrade('buy')
                }
                onHolders={() => show('holders')}
                onSafety={() => show('safety')}
              />
            ) : tab === 'holders' ? (
              <Holders {...{ of: it, facts, wide }} />
            ) : (
              <Trades of={it} />
            )}
          </div>
        </div>
        {wide && <Side {...stands}>{round}</Side>}
      </div>
      {!wide && <Foot box={foot} {...stands} />}
      {!wide && <Note />}
      <Sheet
        of={
          drawer === 'more'
            ? {
                ...{ name: t`More with ${name}`, view: 'more' },
                children: (
                  <More
                    {...{ of: subject, wide }}
                    onShare={share}
                    onBridge={here === USDC[network] ? () => go('/swap', { state: 'bridge' }) : undefined}
                    onEarn={
                      it.rate?.how === 'lent' && here
                        ? () => open(`/way/${lentAt(network, it.id)}`)
                        : undefined
                    }
                    onRemove={
                      here && here !== 'native'
                        ? () => open('/protection/coin', { meant: here, drop: true })
                        : undefined
                    }
                  />
                ),
              }
            : drawer === 'mine' && mine
              ? {
                  name: t`Your ${name}`,
                  view: 'mine',
                  children: <Mine of={mine} usd={priced ? it.usd : undefined} />,
                }
              : undefined
        }
        onClose={() => setDrawer(undefined)}
      />
      {!online && !priced && <NoPrices />}
    </main>
  )
}

/** Its four parts, with a line that slides under the one that's open. */
function Tabs({
  of: now,
  box,
  onPick,
}: {
  of: Tab
  box: React.RefObject<HTMLDivElement | null>
  onPick: (to: Tab) => void
}) {
  useSlide(box, '[aria-selected="true"]', now)
  const step = (by: number) => {
    const next = TABS[(TABS.indexOf(now) + by + TABS.length) % TABS.length] as Tab
    onPick(next)
    box.current?.querySelector<HTMLElement>(`[data-tab="${next}"]`)?.focus()
  }
  return (
    <div
      ref={box}
      className="cp-tabs"
      role="tablist"
      onKeyDown={(e) => {
        const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
        if (by) [e.preventDefault(), step(getComputedStyle(e.currentTarget).direction === 'rtl' ? -by : by)]
      }}
    >
      {TABS.map((k) => (
        <button
          key={k}
          type="button"
          role="tab"
          data-tab={k}
          aria-selected={k === now}
          tabIndex={k === now ? 0 : -1}
          onClick={() => onPick(k)}
        >
          {NAMES[k]()}
        </button>
      ))}
      <i aria-hidden="true" />
    </div>
  )
}

/** Its page, while the list it's on is on its way, or when it didn't come. */
function Waits({ top }: { top: ReactNode }) {
  const { online } = useAround()
  const back = useBack('/explore')
  const wide = useWide()
  const { isError } = useMarket()
  const comes = online && !isError
  return (
    <main className="sc cp" aria-busy={comes}>
      {wide && <Top>{top}</Top>}
      <header className="cp-head">
        <Back onBack={back} />
        {comes && (
          <div className="cp-who">
            <span className="ghost cp-circle" />
            <span className="ghost" style={{ width: 96, height: 17 }} />
          </div>
        )}
      </header>
      <div className="cp-both">
        <div className="cp-main">{comes ? <Still label={t`Loading prices`} /> : <NoPrices />}</div>
      </div>
    </main>
  )
}
