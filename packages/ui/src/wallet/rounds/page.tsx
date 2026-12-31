/**
 * One round of Up or Down: will it be higher at the end than at the start? The address says which one. Without a start
 * it's whichever takes bets, so the page moves on by itself until they're in one.
 */
import { t } from '@lingui/core/macro'
import { ROUND, ROUNDS, type RoundCoin } from '@stillmine/core/config'
import { isRound, nextRound, type Round, roundName, type Side } from '@stillmine/core/rounds/check'
import { phaseOf, timesFor, turnsAt } from '@stillmine/core/rounds/turns'
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Redirect, useLocation } from 'wouter'
import { useOnline } from '../../data.tsx'
import { Caret, Down, Up } from '../../icons/bold.tsx'
import { Help } from '../../icons/bold-market.tsx'
import { Ticket as Slips } from '../../icons/bold-round.tsx'
import { Button } from '../../parts.tsx'
import { Back } from '../back.tsx'
import { useMarket, useSaved, useStranger, useVisits, useWallet } from '../bindings.tsx'
import { useEscape } from '../escape.ts'
import { keeps, Title, Top, useBack, useOpen, useReadTo, useShows, useWide } from '../frame.tsx'
import { weaves } from '../market/tint.ts'
import { useTray } from '../market/tray.ts'
import { Note, note } from '../note.tsx'
import { Sheet, type Shown } from '../sheet.tsx'
import { StrangerFoot } from '../stranger.tsx'
import { ThingLogo } from '../thing.tsx'
import { intoPlus } from '../travel.ts'
import { useLine, useRound, useSlips, useStopped } from './asks.ts'
import { roundAt } from './at.ts'
import { BetTray, goesOn, stakeIn, Waits } from './bet.tsx'
import { leftOf, useClock, useWhen } from './clock.ts'
import { Coins } from './coins.tsx'
import { How } from './how.tsx'
import { Receipt } from './receipt.tsx'
import { asOf, type Slip } from './slips.ts'
import { type Landing, Tickets } from './ticket.tsx'
import { Faces, Strip } from './under.tsx'
import { Watch } from './watch.tsx'
import { Who } from './who.tsx'
import { nameOf, SIDE, thingOf, timesOf } from './words.ts'
import { times, useWritten } from './written.ts'
import { Earlier, type List, Lists, Yours } from './yours.tsx'
import '../swap/swap.css'
import '../market/page.css'
import '../market/graph.css'
import './rounds.css'

const isCoin = (coin: string): coin is RoundCoin => Object.hasOwn(ROUND.coins, coin)
/** Read this far, the large price is out of sight, so it moves up beside the name. In pixels. */
const PAST = 66
/** After the result is known, in milliseconds: long enough to see the price stop. */
const PRINTS = 900
type Drawer = 'who' | 'how' | 'coins' | List
/** A receipt: whose, where they were before it, and the list it was opened from. */
interface Paper {
  key: string
  was: string
  list?: List
}

export function RoundPage(p: { coin: string; minutes: string; start?: string | undefined; top?: ReactNode }) {
  const { network } = useSaved()
  const [minutes, start] = [Number(p.minutes), p.start === undefined ? undefined : Number(p.start)]
  const { coin } = p
  const there = isCoin(coin) && ROUND.minutes.includes(minutes) && !!ROUNDS[network]
  if (!there || (start !== undefined && !isRound({ coin, minutes, start })))
    return <Redirect to="/explore" replace />
  return <One {...{ coin, minutes, start, top: p.top }} />
}

/** Which round is on screen, and the one that takes bets now. */
function useWhich(coin: RoundCoin, minutes: number, start: number | undefined) {
  const opens = useWhen((now) => nextRound(coin, minutes, now).start)
  const next = useMemo((): Round => ({ coin, minutes, start: opens }), [coin, minutes, opens])
  const r = useMemo((): Round => ({ coin, minutes, start: start ?? opens }), [coin, minutes, start, opens])
  return { r, next }
}

function One({
  coin,
  minutes,
  start,
  top,
}: {
  coin: RoundCoin
  minutes: number
  start: number | undefined
  top: ReactNode
}) {
  const [path, go] = useLocation()
  const open = useOpen()
  const leave = useBack('/explore')
  const wide = useWide()
  const page = useReadTo()
  const foot = useRef<HTMLElement>(null)
  const { r, next } = useWhich(coin, minutes, start)
  const is = useRound(r)
  const joined = useSlips()
  const { slips } = joined
  /** With a bet that still runs, the page goes into the plus: that's where it is from now on. */
  const back = () => (slips.some((x) => x.is === 'in') ? intoPlus(leave) : leave())
  const visits = useVisits()
  const stranger = useStranger()
  const { actions } = useWallet()
  /** A side they picked on another page, a bet of theirs that isn't in yet, or a message about how it went. */
  const [came] = useState(() => keeps() as { side?: Side; made?: string; told?: true })
  /** On a phone the foot is grown into the tray. On a computer it's always open, and this is what they last touched. */
  const [side, setSide] = useState(() => came.side)
  /** The round they said yes for, and that bet, until it's in its place. */
  const [joins, setJoins] = useState(() => (came.made ? r : undefined))
  const [made, setMade] = useState(came.made)
  const [lands, setLands] = useState<Landing>()
  const holds = useRef(false)
  const [past, setPast] = useState(false)
  const { data: market } = useMarket()
  const tint = market?.things.find((x) => x.id === thingOf(coin))?.tint ?? '#8a8983'

  const to = (address: string, more?: object) =>
    go(address, { replace: true, state: { ...keeps(), ...more } })
  /** Nothing: whichever takes bets. */
  const show = (which: Round | undefined) => to(which ? roundAt(which) : `/round/${coin}/${minutes}`)
  const mine = useMemo(() => stakeIn(slips, r), [slips, r])
  const isIn = mine.up + mine.down > 0n
  const acts = useRef({ show })
  acts.current = { show }
  // Once they're in it, the page stays with that one.
  useEffect(() => {
    if (start === undefined && isIn) acts.current.show(r)
  }, [start, isIn, r])

  // What's open is kept with the page: a receipt of another coin is another page.
  const [drawer, setDrawer] = useState(() => keeps().drawer as Drawer | undefined)
  const [paper, setPaper] = useState(() => keeps().paper as Paper | undefined)
  const printed = paper && slips.find((x) => x.key === paper.key)
  /** Where they were before the list showed them something by itself. */
  const from = useRef<string>(undefined)
  const goesBack = () => {
    if (from.current) to(from.current)
    from.current = undefined
  }
  const pull = (which: Drawer | undefined) => {
    if (drawer === 'earlier') goesBack()
    // With nothing of their own yet, what was before says more.
    const none = which === 'mine' && !slips.length && !joined.waits
    const now = none ? 'earlier' : which
    if (now === 'earlier') from.current = path
    setDrawer(now)
  }
  const print = (key: string, list?: List) => {
    const x = slips.find((s) => s.key === key)
    if (!x) return
    const next: Paper = { key, was: from.current ?? path, ...(list && { list }) }
    from.current = undefined
    setDrawer(undefined)
    setPaper(next)
    to(roundAt(x.round), { paper: next, drawer: undefined })
  }
  const tear = (away?: () => void) => {
    setPaper(undefined)
    if (away) {
      to(path, { paper: undefined })
      return away()
    }
    if (paper?.list) setDrawer(paper.list)
    if (paper) to(paper.was, { paper: undefined, drawer: paper.list })
  }

  const tray = !!side && !wide
  useTray(page, foot, tray)
  // It closed while they were choosing, so what they chose is for the next one.
  const was = useRef(next)
  useEffect(() => {
    const before = was.current
    was.current = next
    if (before.start === next.start || before.coin !== next.coin || before.minutes !== next.minutes) return
    if (!tray || joins) return
    acts.current.show(undefined)
    note(t`That one just closed. Now it’s ${timesOf(next)}`)
  }, [next, tray, joins])
  // They're watching it end: the receipt is printed as soon as it's known how.
  const nameHere = roundName(r)
  useShows(nameHere)
  const waited = useRef(came.told && nameHere)
  const ended = slips.filter((x) => roundName(x.round) === nameHere).map((x) => asOf(x, is))
  if (ended.some((x) => x.is === 'in')) waited.current = nameHere
  const best = ended.every((x) => x.is !== 'in')
    ? ended.reduce<Slip | undefined>((a, b) => (a && a.got >= b.got ? a : b), undefined)?.key
    : undefined
  const free = !tray && !drawer && !paper
  // biome-ignore lint/correctness/useExhaustiveDependencies: when it's known, or when nothing's in its way anymore
  useEffect(() => {
    if (!best || !free || waited.current !== nameHere) return
    const id = setTimeout(() => {
      waited.current = undefined
      print(best)
    }, PRINTS)
    return () => clearTimeout(id)
  }, [best, free, nameHere])
  useEffect(() => {
    const el = page.current
    if (!el) return
    const read = () => setPast(el.scrollTop > PAST)
    el.addEventListener('scroll', read, { passive: true })
    return () => el.removeEventListener('scroll', read)
  }, [page])

  const bet = (to: Side) => {
    if (visits) return open('/swap')
    // Up and Down are always about the round that takes bets now.
    if (start !== undefined && start !== next.start && !joins) show(undefined)
    setLands(undefined)
    setPaper(undefined)
    setSide(to)
  }
  const shut = () => {
    if (holds.current) return note(t`Keep this page open until it’s done`)
    setSide(undefined)
    if (goesOn(actions, made)) note(t`Your bet goes on. We’ll tell you`)
    setMade(undefined)
    setJoins(undefined)
  }
  const onIn = useCallback((key: string, from: DOMRect | undefined) => {
    setSide(undefined)
    setJoins(undefined)
    if (from) setLands({ key, from })
  }, [])
  const trays = !stranger && (tray || wide) && (
    <BetTray
      {...{ slips, made, holds, onIn }}
      round={joins ?? next}
      side={side ?? 'up'}
      onSide={bet}
      onClose={wide ? undefined : shut}
      onMade={(id) => [setMade(id), !id && !holds.current && setJoins(undefined)]}
      onYes={() => [setJoins(next), show(next)]}
      onNext={() => [setJoins(undefined), show(undefined)]}
    />
  )
  const slip = printed && (
    <Receipt
      slip={printed}
      listed={!!paper?.list}
      onClose={() => tear()}
      onNext={() => tear(() => show(undefined))}
      onMore={() => tear(() => bet(printed.side))}
    />
  )
  const pick = (c: RoundCoin) => {
    setDrawer(undefined)
    if (c !== coin) to(`/round/${c}/${minutes}`)
  }
  const aside = () => page.current?.querySelector('.cp-side')
  const shows = ((): Shown | undefined => {
    if (wide && slip)
      return { name: t`Receipt`, view: 'paper', bare: true, dim: 'light', over: aside, children: slip }
    if (drawer === 'who') return { name: t`Who’s in`, view: drawer, children: <Who {...{ r, is, mine }} /> }
    if (drawer === 'how') return { name: t`How a round works`, view: drawer, children: <How r={r} /> }
    if (drawer === 'coins')
      return {
        ...{ name: t`Pick a coin`, view: drawer },
        children: <Coins now={coin} onPick={pick} onPage={() => open(`/coin/${thingOf(coin)}`)} />,
      }
    if (!drawer) return
    const head = <Lists now={drawer} onPick={pull} />
    if (drawer === 'mine')
      return {
        ...{
          name: t`Rounds you joined`,
          view: drawer,
          head,
          over: aside,
          ...(wide && { dim: 'light' as const }),
        },
        children: <Yours of={joined} onSlip={(key) => print(key, 'mine')} />,
      }
    return {
      ...{ name: t`Earlier rounds`, view: drawer, head, over: aside, dim: 'none' as const },
      children: (
        <Earlier
          {...{ r, wide, slips }}
          onSee={(to, chosen) => {
            if (chosen) from.current = undefined
            show(to)
          }}
          onSlip={(key) => print(key, 'earlier')}
        />
      ),
    }
  })()
  const steps = tray ? shut : !wide && slip ? () => tear() : undefined
  useEscape(steps)
  const name = nameOf(coin)
  const logo = <ThingLogo of={{ id: thingOf(coin), code: coin }} />
  return (
    <main
      ref={page}
      className="sc cp ud"
      data-past={past || undefined}
      data-tray={tray || undefined}
      data-paper={(!wide && !!slip) || undefined}
      style={weaves(tint)}
    >
      {wide && <Top>{top}</Top>}
      <header className="cp-head">
        <Back onBack={steps ?? back} />
        <button
          type="button"
          className="cp-who"
          aria-label={t`${name}. Pick another coin`}
          onClick={() => pull('coins')}
        >
          {logo}
          <span className="cp-name">
            <span className="ud-name">
              <Title className="">{name}</Title>
              <Caret size={14} />
            </span>
            <small>
              <span>{t`Up or Down`}</span>
              <span aria-hidden="true">{past && <Small r={r} />}</span>
            </small>
          </span>
        </button>
        <button
          type="button"
          className="cp-tool"
          aria-label={t`How a round works`}
          onClick={() => pull('how')}
        >
          <Help size={23} />
        </button>
        <button
          type="button"
          className="cp-tool"
          aria-label={t`Rounds you joined`}
          onClick={() => pull('mine')}
        >
          <Slips size={23} />
        </button>
      </header>
      <div className="cp-both">
        <div className="cp-main ud-main">
          <Watch
            {...{ r, is, tint }}
            pick={r.start === (joins ?? next).start ? side : undefined}
            onLength={(m) => to(`/round/${coin}/${m}`)}
            onSide={bet}
          />
          <div className="ud-under">
            {!wide && <Faces {...{ r, is, mine }} onPress={() => pull('who')} />}
            <Strip {...{ r, next, slips }} onGo={show} />
          </div>
          {!wide && !tray && !slip && (
            <Tickets {...{ slips, lands }} here={r} onTicket={(key) => print(key)} />
          )}
          {wide && (
            <section className="cp-card ud-in-it" aria-label={t`Who’s in`}>
              <Who {...{ r, is, mine }} />
            </section>
          )}
        </div>
        {wide && (
          <aside className="cp-side">
            <Tickets {...{ slips, lands }} here={r} onTicket={(key) => print(key)} />
            <div className="cp-card">{stranger ? <StrangerFoot /> : trays}</div>
            <section className="cp-card">
              <h3>{t`Other coins`}</h3>
              <Coins now={coin} others onPick={pick} />
            </section>
          </aside>
        )}
      </div>
      {!wide && (
        <footer ref={foot} className="cp-foot" data-tray={tray || undefined} data-paper={!!slip || undefined}>
          {slip && (
            <button
              type="button"
              className="rc-dim"
              tabIndex={-1}
              aria-label={t`Close this`}
              onClick={() => tear()}
            />
          )}
          {slip || trays || <Sides next={next} onSide={bet} />}
        </footer>
      )}
      <Sheet {...(shows && { of: shows })} onClose={() => (wide && slip ? tear() : pull(undefined))} />
      {!wide && <Note />}
    </main>
  )
}

/** The price and the time that's left, beside the name, once the large ones are out of sight. */
function Small({ r }: { r: Round }) {
  const { price } = useWritten()
  const now = useClock()
  const usd = useLine(r.coin)?.points.at(-1)?.usd
  return (
    <>
      {usd !== undefined && price(usd)} <b>{phaseOf(r, now) !== 'asks' && leftOf(turnsAt(r, now) - now)}</b>
    </>
  )
}

/** The two buttons. Each says how many times their money comes back, as things stand. */
function Sides({ next, onSide }: { next: Round; onSide: (side: Side) => void }) {
  const is = useRound(next)
  const stopped = useStopped(next.coin)
  const stranger = useStranger()
  const online = useOnline()
  if (stranger) return <StrangerFoot />
  return (
    <>
      <Waits stopped={stopped !== undefined} />
      {(['up', 'down'] as const).map((side) => {
        const n = timesFor(is, side)
        const Icon = side === 'up' ? Up : Down
        return (
          <Button
            key={side}
            className="ud-side"
            data-side={side}
            disabled={!online || stopped !== undefined}
            onClick={() => onSide(side)}
          >
            <Icon size={18} />
            {SIDE[side]}
            {n !== undefined && <span>{times(n)}</span>}
          </Button>
        )
      })}
    </>
  )
}
