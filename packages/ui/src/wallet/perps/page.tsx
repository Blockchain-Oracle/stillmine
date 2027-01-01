/**
 * A coin to go long or short on: its price, how far it goes in a day, and what they have open. Everything is decided
 * and changed at the foot of a phone, or in the card beside the graph, so the price stays in sight.
 */
import { plural, t } from '@lingui/core/macro'
import type { Alert } from '@stillmine/core/alerts'
import type { TradeCoin } from '@stillmine/core/config'
import { AGO, isSteady, moved, type Thing, thingOf } from '@stillmine/core/market'
import { ltr, percent } from '@stillmine/core/say'
import { isTradeCoin, type Open, thingIdOf, wonAt, worthAt } from '@stillmine/core/trade/check'
import { byItself } from '@stillmine/core/trade/ended'
import type { Waiting } from '@stillmine/core/trade/read'
import { isNearEnd, marketsFor, openAt } from '@stillmine/core/trade/sums'
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { Redirect, useLocation } from 'wouter'
import { useOnline } from '../../data.tsx'
import { Bell, BellOn, Caret, Down, Up } from '../../icons/bold.tsx'
import { Onward, Star, Starred } from '../../icons/bold-market.tsx'
import { Button } from '../../parts.tsx'
import { useAlerts } from '../alerts.ts'
import { useWhole } from '../amount/rows.tsx'
import { Back } from '../back.tsx'
import {
  useHide,
  useMarket,
  useMoney,
  useSaved,
  useSeen,
  useStars,
  useStranger,
  useVisits,
  useWallet,
} from '../bindings.tsx'
import { useEscape } from '../escape.ts'
import { keep, keeps, Title, Top, useBack, useOpen, useReadTo, useShows, useWide } from '../frame.tsx'
import { useAiming, usePinning } from '../market/aim.ts'
import { AlertTray, useMayAlert } from '../market/alert.tsx'
import type { Pull } from '../market/drawing.ts'
import { Graph, Still } from '../market/graph.tsx'
import { weaves } from '../market/tint.ts'
import { useTray } from '../market/tray.ts'
import { Note, note } from '../note.tsx'
import { goesOn } from '../rounds/bet.tsx'
import { usdOf } from '../rounds/slips.ts'
import { Sheet, type Shown } from '../sheet.tsx'
import { StrangerFoot } from '../stranger.tsx'
import { NoPrices, ThingLogo } from '../thing.tsx'
import { intoPlus } from '../travel.ts'
import { isLost } from '../undone.tsx'
import { AddTray, type ChangeOf, type Said } from './add.tsx'
import { After } from './after.tsx'
import { perpAt } from './at.ts'
import { Card, type Changes } from './card.tsx'
import { CloseTray } from './close.tsx'
import { Coins } from './coins.tsx'
import { Days } from './days.tsx'
import { EndsTray } from './ends.tsx'
import { First, useTaught } from './first.tsx'
import { BackTray, Lies } from './lies.tsx'
import { priceOf, usePricesNow } from './live.ts'
import { useEnded, useTrades } from './mine.ts'
import { OpenTray } from './open.tsx'
import { type Pen, restPins } from './pins.ts'
import { Slip } from './slip.tsx'
import { spanOf, stepFor, timesNow } from './sums.ts'
import { Under } from './under.tsx'
import { endOf, NAME, nameOf, signed, timesOf, wayOf } from './words.ts'
import '../swap/swap.css'
import '../market/page.css'
import '../market/graph.css'
import '../market/trade.css'
import '../rounds/rounds.css'
import './perps.css'

/** Read this far, the large price is out of sight, so it moves up beside the name. In pixels. */
const PAST = 66
/** Milliseconds after one closed by itself, so the price is seen getting there first. Longer with something in the way. */
const [PRINTS, WAITS] = [240, 420]
const NONE: number[] = []
/** What they're doing, in the foot or in the card. */
type Task = 'open' | 'close' | 'undo' | Changes
/** What brought them here: which way, how one ended, or one that's still on its way. */
interface Came {
  long?: boolean
  made?: string
  /** The record of one that closed. */
  slip?: string
  trade?: string
  /** From "long btc 5x 20" in search. */
  times?: number
  amount?: string
  /** They want to be told at a price. */
  rings?: true
  /** It has to be closed before they leave with their address. */
  closes?: true
}

export function PerpPage({ on, top }: { on: string; top?: ReactNode }) {
  const { network } = useSaved()
  if (!isTradeCoin(on) || !marketsFor(network, on).length) return <Redirect to="/explore" replace />
  return <One {...{ on, top }} />
}

function One({ on, top }: { on: TradeCoin; top: ReactNode }) {
  const asked = useMarket()
  const { data: market } = asked
  const online = useOnline()
  const back = useBack('/explore')
  const wide = useWide()
  const it = thingOf(market?.things ?? [], thingIdOf(on))
  if (it) return <Its {...{ on, it, top, wide }} />
  const comes = !isLost(asked, online)
  return (
    <main className="sc cp lv" aria-busy={comes}>
      {wide && <Top>{top}</Top>}
      <header className="cp-head">
        <Back onBack={back} />
        <div className="cp-who">
          <ThingLogo of={{ id: thingIdOf(on), code: on }} />
          <span className="cp-name">
            <Title className="">{nameOf(on)}</Title>
          </span>
        </div>
      </header>
      <div className="cp-both">
        <div className="cp-main">{comes ? <Still label={t`Loading prices`} /> : <NoPrices />}</div>
      </div>
    </main>
  )
}

function Its({ on, it, top, wide }: { on: TradeCoin; it: Thing; top: ReactNode; wide: boolean }) {
  const [, go] = useLocation()
  const open = useOpen()
  const back = useBack('/explore')
  const page = useReadTo()
  useShows(perpAt(on))
  const foot = useRef<HTMLElement>(null)
  const { network, guard } = useSaved()
  const online = useOnline()
  const { actions } = useWallet()
  const { rate, price, money } = useMoney()
  const whole = useWhole()
  const hide = useHide()
  const visits = useVisits()
  const stranger = useStranger()
  const name = nameOf(on)

  /* ---- The price, and what's known about the market ---- */
  const prices = usePricesNow()
  const now = priceOf(prices?.[on], it.usd)
  const usd = now?.usd ?? it.usd
  const pen: Pen = { rate, price, whole }
  const trades = useTrades(true, true)
  const all = trades.data?.open ?? (guard ? undefined : [])
  const mine = (all ?? []).filter((o) => o.on === on)
  const [came] = useState(() => keeps() as Came)
  const [which, setWhich] = useState(came.trade)
  const o = mine.find((x) => x.id === which) ?? mine[0]
  /** With one open, the page goes into the plus: that's where it is from now on. */
  const leave = () => (o ? intoPlus(back) : back())
  const markets = marketsFor(network, on)
  const place = openAt(markets, on, trades.data)
  // Zenex fills an order a few seconds after it has it. One it never took still has their money.
  const waits = (on === 'XLM' && trades.data?.waiting) || NOTHING
  const isSoon = (w: Waiting) => w.until >= (trades.data?.block ?? 0)
  const soon = waits.find(isSoon)
  const stuck = waits.find((w) => !isSoon(w) && w.put > 0n)
  const lies = soon ?? stuck
  const { by, most } = place ?? (markets[0] as (typeof markets)[number])

  /* ---- What they do ---- */
  const { taught, learns } = useTaught()
  /** They pressed Long or Short somewhere else. */
  const asked = came.long !== undefined && !wide
  const learnsNow = asked && !taught && !came.made
  const [task, setTask] = useState<Task | undefined>(() => (asked && !learnsNow ? 'open' : undefined))
  const [long, setLong] = useState(came.long ?? true)
  const [times, setTimes] = useState(came.times ?? 1)
  const [made, setMade] = useState<{ id: string; said: Said } | undefined>(() =>
    came.made ? { id: came.made, said: {} } : undefined,
  )
  /** They've touched the form that always stands there on a computer. */
  const [uses, setUses] = useState(false)
  const holds = useRef(false)
  const pulled = useRef<((p: Pull) => void) | undefined>(undefined)
  const pins = usePinning()
  const [drawer, setDrawer] = useState<'coins' | 'first' | undefined>(learnsNow ? 'first' : undefined)
  /** After the short pages, this is what they were about to do. */
  const goes = useRef<boolean | undefined>(learnsNow ? came.long : undefined)
  const aim = useAiming()
  const { its: rings } = useAlerts(it.id)
  const mayAlert = useMayAlert()
  const [alert, setAlert] = useState<{ edit?: Alert | undefined }>()
  const [stars, press] = useStars()
  const starred = stars.includes(it.id)
  const { saw } = useSeen()
  const known = useRef(saw)
  known.current = saw
  useEffect(() => known.current(it.id), [it.id])

  const action = actions.find((a) => a.id === made?.id)
  const its = action?.what.kind === 'trade' ? action.what : undefined
  const busy = !!action && !!its
  // Once it's sent, nothing needs this page anymore. The tray that said so is gone.
  useEffect(() => {
    if (busy) holds.current = false
  }, [busy])
  /** Anything but looking at it. */
  const does: Task | undefined = task ?? (busy ? 'open' : wide && !o && place && !lies ? 'open' : undefined)
  const chosen = does === 'open' ? (wide && !task ? uses : true) : !!does
  const change = (to: Task) => {
    // Without a wallet on this network there's nothing to pay with, so that page makes one.
    if (visits) return open('/add')
    if (holds.current) return note(t`Keep this page open until it’s done`)
    setAlert(undefined)
    setPaper(undefined)
    setMade(undefined)
    setTask(to)
  }
  const starts = (to: boolean) => {
    if (visits) return open('/add')
    setLong(to)
    if (!taught && now && !wide) {
      goes.current = to
      return setDrawer('first')
    }
    change('open')
  }
  const shut = () => {
    if (alert) return setAlert(undefined)
    if (holds.current) return note(t`Keep this page open until it’s done`)
    if (goesOn(actions, made?.id)) note(t`It goes on. We’ll tell you`)
    setTask(undefined)
    setMade(undefined)
    setUses(false)
  }
  const ends = () => {
    setTask(undefined)
    setMade(undefined)
    setUses(false)
  }

  /* ---- The graph shows what they choose, and what they have ---- */
  const step = o ? stepFor(usdOf(o.put) * rate) / rate : 1
  const [away, setAway] = useState<number>()
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when they begin with something
  useEffect(() => {
    if (!chosen || busy) return setAway(undefined)
    if (does === 'open') return setAway(1)
    setAway(
      o && now && does && does !== 'close' && does !== 'undo' ? spanOf(o, does, now.units, step) : undefined,
    )
  }, [chosen, busy, does, on])
  const rests = !chosen && !busy
  const says = o && `${o.id} ${o.version} ${o.put} ${o.stop?.at} ${o.stop?.follow} ${o.profit?.at} ${o.ends}`
  // biome-ignore lint/correctness/useExhaustiveDependencies: `o` and `pen` are new with every price, and say the same
  useEffect(() => {
    if (rests) pins.set(o ? { list: restPins(o, pen) } : undefined)
  }, [pins, rests, says, rate])
  const acts = useRef({ change, does, o, busy })
  acts.current = { change, does, o, busy }
  const onPin = useCallback((to: Pull) => {
    const { change, does, o, busy } = acts.current
    if (busy) return
    const goal = to.id === 'stop' || to.id === 'profit' ? to.id : undefined
    if (goal && o && does !== goal) return change(goal)
    pulled.current?.(to)
  }, [])

  /* ---- How one ended ---- */
  const [gone, setGone] = useState<string>()
  const { data: ended } = useEnded(true, !!gone)
  const [paper, setPaper] = useState<string | undefined>(came.slip)
  const slip = ended?.find((e) => e.hash === paper)
  const last = ended?.find((e) => e.on === on)
  const cut = o && ended?.find((e) => e.id === o.id && e.why === 'end' && e.left)
  // One of theirs isn't there anymore and they didn't close it: how it ended is told as soon as it's known.
  const were = useRef<readonly Open[]>(NOTHING)
  const closes = actions.some((a) => a.what.kind === 'trade' && a.what.does === 'close' && a.id === made?.id)
  useEffect(() => {
    if (!all) return
    const lost = were.current.find((x) => x.on === on && !all.some((y) => y.id === x.id))
    were.current = all
    if (lost && !closes) setGone(lost.id)
  }, [all, on, closes])
  const told = gone && ended?.find((e) => e.id === gone && byItself(e))?.hash
  useEffect(() => {
    if (!told) return
    const id = setTimeout(
      () => {
        setGone(undefined)
        if (holds.current) return
        setTask(undefined)
        setPaper(told)
      },
      task ? WAITS : PRINTS,
    )
    return () => clearTimeout(id)
  }, [told, task])

  /* ---- The page ---- */
  const [past, setPast] = useState(false)
  useEffect(() => {
    const el = page.current
    if (!el) return
    const read = () => setPast(el.scrollTop > PAST)
    el.addEventListener('scroll', read, { passive: true })
    return () => el.removeEventListener('scroll', read)
  }, [page])
  const tray = !wide && (!!alert || !!task || busy)
  useTray(page, foot, tray)
  const offered = Math.max(2, Math.round(o ? timesNow(o) : wide && times > 1 ? times : Math.min(10, most)))
  const [looked, setLooked] = useState<number>()
  const seen = Math.min(looked ?? offered, most)
  // Another number was chosen or opened, so the days show that one.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when what's offered changes
  useEffect(() => setLooked(undefined), [offered])

  const day = it.ago[AGO.indexOf('1D')] ?? undefined
  const change1 = moved(it, '1D')
  const tells = {
    of: o as Open,
    ...{ now, pen, pins, rests: busy, holds, onClose: shut },
    onMade: (id: string, said: Said) => setMade({ id, said }),
  } satisfies ChangeOf
  const off = !online || trades.late
  const form =
    alert && now ? (
      <AlertTray {...{ coin: it.id, name, usd, aim, edit: alert.edit, onShut: () => setAlert(undefined) }} />
    ) : busy && action && its ? (
      <After
        {...{ a: action, what: its, said: made?.said ?? {}, now }}
        open={
          mine.find((x) => (its.does === 'open' ? x.long === its.long : x.id === its.id)) ??
          (its.does === 'open' ? undefined : o)
        }
        onAgain={() => setMade(undefined)}
        onDone={ends}
        onClose={wide ? undefined : shut}
      />
    ) : does === 'open' && wide && !taught && now ? (
      <First {...{ on, by, most, now }} onDone={learns} />
    ) : does === 'open' ? (
      <OpenTray
        {...{ on, by, most, now, long, times, holds, pen, pulled }}
        open={all ?? []}
        made={!!trades.data?.made}
        begins={came.amount}
        onLong={setLong}
        onTimes={setTimes}
        onClose={wide ? undefined : shut}
        onUse={() => setUses(true)}
        pins={chosen ? pins : undefined}
        rests={busy}
        onMade={tells.onMade}
      />
    ) : stuck && does === 'undo' ? (
      <BackTray {...tells} of={stuck} />
    ) : o && does === 'add' ? (
      <AddTray {...tells} />
    ) : o && does === 'close' ? (
      <CloseTray {...tells} />
    ) : o && (does === 'stop' || does === 'profit') ? (
      <EndsTray {...tells} goal={does} onGoal={setTask} pulled={pulled} />
    ) : undefined

  const near = !!o && !!now && isNearEnd(o, now.units)
  const why = !place
    ? trades.data?.halted.includes(on)
      ? t`${name} is paused right now. New trades open again later.`
      : t`No new trades right now. They open again later.`
    : undefined
  const rest = o ? (
    <div className="lv-now" data-near={near || undefined}>
      <span>
        <b>{now ? hide(money(usdOf(worthAt(o, now.units)))) : '—'}</b>
        <small>{t`if you close now`}</small>
      </span>
      <Button quiet={near} disabled={off || !now || soon?.does === 'close'} onClick={() => change('close')}>
        {t`Close`}
      </Button>
      {near && <Button disabled={off} onClick={() => change('add')}>{t`Add money`}</Button>}
    </div>
  ) : stranger ? (
    <StrangerFoot />
  ) : lies ? (
    <Lies of={lies} soon={!!soon} {...{ off }} onBack={() => change('undo')} />
  ) : why ? (
    <p className="lv-why">{why}</p>
  ) : trades.isError && !all ? (
    <Button quiet busy={trades.isFetching} onClick={() => void trades.refetch()}>
      {t`Ask Stellar again`}
    </Button>
  ) : (
    [true, false].map((to) => (
      <Button
        key={String(to)}
        className="ud-side"
        data-side={to ? 'up' : 'down'}
        disabled={!online || !now || !all}
        onClick={() => starts(to)}
      >
        {to ? <Up size={18} /> : <Down size={18} />}
        {wayOf(to)}
      </Button>
    ))
  )
  const card = o && now && (
    <Card
      {...{ of: o, now, cut, closes: soon?.does === 'close' }}
      off={off || !!alert}
      onChange={(what) => change(what)}
    />
  )
  const others = mine.length > 1 && now && (
    <div className="lv-others">
      {mine
        .filter((x) => x !== o)
        .map((x) => (
          <button key={x.id} type="button" onClick={() => [setTask(undefined), setWhich(x.id)]}>
            <span>
              <span>{wayOf(x.long)}</span> <em>{timesOf(timesNow(x))}</em>
            </span>
            <b data-tone={wonAt(x, now.units) < 0n ? 'out' : 'in'}>
              {hide(signed(usdOf(wonAt(x, now.units)), money))}
            </b>
            <Onward size={18} />
          </button>
        ))}
    </div>
  )
  const stuckRow = o && stuck && (
    <button type="button" className="lv-last" disabled={off} onClick={() => change('undo')}>
      <b>{t`${hide(money(usdOf(stuck.put)))} is at ${NAME.zenex}`}</b>
      <span>{t`Take it back`}</span>
      <Onward size={18} />
    </button>
  )
  const lastRow = !o && last && (
    <button type="button" className="lv-last" onClick={() => setPaper(last.hash)}>
      <b>{last.long ? t`Your last long` : t`Your last short`}</b>
      <span data-tone={endOf(last).won > 0 ? 'in' : undefined}>{hide(signed(endOf(last).won, money))}</span>
      <Onward size={18} />
    </button>
  )

  const tear = () => setPaper(undefined)
  const receipt = slip && <Slip of={slip} onClose={tear} />
  const inFoot = !wide && receipt
  const aside = () => page.current?.querySelector('.cp-side')
  const shows = ((): Shown | undefined => {
    if (wide && receipt)
      return { name: t`Receipt`, view: 'paper', bare: true, dim: 'light', over: aside, children: receipt }
    if (drawer === 'coins')
      return {
        ...{ name: t`Perps`, view: drawer },
        children: (
          <Coins
            now={on}
            onPick={(to) => [setDrawer(undefined), to !== on && go(perpAt(to), { replace: true })]}
          />
        ),
      }
    if (drawer === 'first' && now)
      return {
        ...{ name: t`Long and short`, view: drawer, plain: true },
        children: (
          <First
            {...{ on, by, most, now }}
            onDone={() => {
              learns()
              setDrawer(undefined)
              if (goes.current !== undefined) change('open')
              goes.current = undefined
            }}
          />
        ),
      }
    return undefined
  })()
  const steps = tray ? shut : inFoot ? tear : undefined
  useEscape(steps ?? (wide && (task || alert) ? shut : undefined))
  const onAlert = () => {
    if (holds.current) return note(t`Keep this page open until it’s done`)
    if (!mayAlert()) return
    ends()
    setAlert({})
  }
  const onRing = useCallback(
    (id: string) => !holds.current && setAlert({ edit: rings.find((a) => a.id === id) }),
    [rings],
  )
  const has = !!o
  useEffect(() => {
    if (!came.closes || !has || !keeps().closes) return
    keep({ closes: undefined })
    setTask('close')
  }, [came, has])
  // The list beside Explore has a button for this too.
  const begins = useRef(onAlert)
  begins.current = onAlert
  useEffect(() => {
    if (!came.rings) return
    keep({ rings: undefined })
    begins.current()
  }, [came])
  return (
    <main
      ref={page}
      className="sc cp lv"
      data-past={past || undefined}
      data-tray={tray || undefined}
      data-alert={!!alert || undefined}
      data-paper={!!inFoot || undefined}
      data-has={!!o || undefined}
      style={weaves(it.tint)}
    >
      {wide && <Top>{top}</Top>}
      <header className="cp-head">
        <Back onBack={steps ?? leave} />
        <button
          type="button"
          className="cp-who"
          aria-label={t`${name}. Pick another coin`}
          onClick={() => setDrawer('coins')}
        >
          <ThingLogo of={it} />
          <span className="cp-name">
            <span className="ud-name">
              <Title className="">{name}</Title>
              <em className="lv-perp">{t`Perp`}</em>
              <Caret size={14} />
            </span>
            <small>
              <span>{t`Long or short, up to ${ltr(`${most}×`)}`}</span>
              <span aria-hidden="true">
                {price(usd)}{' '}
                {change1 !== undefined && Math.abs(change1) >= 5e-4 && (
                  <b data-way={change1 < 0 ? 'down' : 'up'}>
                    {ltr(`${change1 < 0 ? '−' : '+'}${percent(Math.abs(change1))}`)}
                  </b>
                )}
              </span>
            </small>
          </span>
        </button>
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
      </header>
      <div className="cp-both">
        <div className="cp-main">
          <Graph
            {...{ id: it.id, name, usd, day, dots: NO_DOTS, rings, onRing, aim, pins, onPin, away }}
            ghost={<ThingLogo of={it} plain mark />}
            first={it.line ?? NONE}
            calm={false}
            steady={isSteady(it)}
            start="bars"
          />
          {!wide && card}
          {!wide && stuckRow}
          {!wide && others}
          {!wide && lastRow}
          <Under
            {...{ on, by, usd, of: it }}
            onCoin={() => open(`/coin/${it.id}`)}
            onHelp={() => setDrawer('first')}
          >
            <Days
              {...{ id: it.id, name, usd, by, most, wide }}
              times={seen}
              onTimes={(n) => [
                setLooked(n),
                wide && does === 'open' && !busy && [setUses(true), setTimes(n)],
              ]}
            />
          </Under>
        </div>
        {wide && (
          <aside className="cp-side">
            <div className="cp-card">
              {stranger ? (
                <StrangerFoot />
              ) : (
                (form ?? (
                  <>
                    {card}
                    {rest}
                  </>
                ))
              )}
            </div>
            {stuckRow && <div className="cp-card">{stuckRow}</div>}
            {others && <div className="cp-card">{others}</div>}
            {lastRow && <div className="cp-card">{lastRow}</div>}
            <section className="cp-card">
              <h3>{t`Other perps`}</h3>
              <Coins
                now={on}
                onPick={(to) => go(perpAt(to), { replace: true })}
                onAll={() => setDrawer('coins')}
              />
            </section>
          </aside>
        )}
      </div>
      {!wide && (
        <footer
          ref={foot}
          className="cp-foot"
          data-tray={tray || undefined}
          data-paper={!!inFoot || undefined}
        >
          {inFoot && (
            <button
              type="button"
              className="rc-dim"
              tabIndex={-1}
              aria-label={t`Close this`}
              onClick={tear}
            />
          )}
          {inFoot || form || rest}
        </footer>
      )}
      <Sheet
        {...(shows && { of: shows })}
        onClose={() => {
          if (wide && receipt) return tear()
          if (drawer === 'first') learns()
          goes.current = undefined
          setDrawer(undefined)
        }}
      />
      {!wide && <Note />}
    </main>
  )
}
const NOTHING: readonly never[] = []
const NO_DOTS: [] = []
