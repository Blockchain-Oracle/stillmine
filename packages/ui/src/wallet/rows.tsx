/** One line of what happened. The same line in Home's Latest and in Activity, from the moment of approval. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import {
  type Action,
  type Earn,
  gave,
  goesIn,
  isRunning,
  type Memo,
  moved,
  needsLastLook,
  paidIn,
  paidTo,
  spent,
  wayOn,
} from '@stillmine/core/flow'
import { fromUnits } from '@stillmine/core/money'
import { type Item, weekOf } from '@stillmine/core/read/activity'
import { cameIn } from '@stillmine/core/read/arrivals'
import type { Row } from '@stillmine/core/read/rows'
import { clock } from '@stillmine/core/read/view'
import { type Round, roundIn, type Side } from '@stillmine/core/rounds/check'
import { capital, day, ltr } from '@stillmine/core/say'
import { thingIdOf } from '@stillmine/core/trade/check'
import { ago, ON_ITS_WAY, placeName } from '@stillmine/core/words'
import { memo, type ReactNode } from 'react'
import { Down, Grown, Minus, Swap, Up } from '../icons/bold.tsx'
import { Trend } from '../icons/bold-market.tsx'
import { Ticket } from '../icons/bold-round.tsx'
import { AlertCircle, ArrowDown, ArrowUp, Globe, Link, Percent, Plus, Repeat, ShieldTick } from '../icons.tsx'
import { Spinner } from '../parts.tsx'
import { type Called, useCalled, useHide, useNameOf, useNames, useNow, useSaved } from './bindings.tsx'
import { DID, DO, DOING } from './earn/words.ts'
import { Face } from './face.tsx'
import { useFollow, useOpen } from './frame.tsx'
import { useWhich, type Which } from './perps/mine.ts'
import { ENDS, titleOf } from './perps/words.ts'
import { Badged, brief, itemName, Paid } from './pieces.tsx'
import { nameOf, SIDE, thingOf, timesOf } from './rounds/words.ts'
import { ThingLogo } from './thing.tsx'

/** What a row is called when it isn't money going to or from someone. */
export const SAYS: Record<Row['kind'], string> = {
  get received() {
    return t`Received`
  },
  get sent() {
    return t`Sent`
  },
  get left() {
    return t`Left this wallet`
  },
  get opened() {
    return t`Wallet opened`
  },
  get protected() {
    return t`Made quantum-safe`
  },
  get deposit() {
    return t`Stellar’s deposit`
  },
  get 'coin-added'() {
    return t`Coin added`
  },
  get 'coin-gone'() {
    return t`Coin removed`
  },
  get security() {
    return t`Security changed`
  },
  get allowed() {
    return t`Permission given`
  },
  get ended() {
    return t`Permission ended`
  },
  get offer() {
    return t`Offer placed`
  },
  get 'offer-ended'() {
    return t`Offer cancelled`
  },
  get swapped() {
    return t`Swapped`
  },
  get 'picked-up'() {
    return t`Picked up money`
  },
  get back() {
    return t`Came back`
  },
  get pool() {
    return t`Trading pool`
  },
  get app() {
    return t`Used an app`
  },
  get earn() {
    return t`Earn`
  },
  get bet() {
    return t`Up or Down`
  },
  get 'paid-out'() {
    return t`Paid out`
  },
  get trade() {
    return t`Long or short`
  },
  get 'trade-back'() {
    return t`Trade closed`
  },
}

/** "Bitcoin, Up": which one, and the side they're on. */
export const onRound = ({ coin }: Round, side?: Side) =>
  side ? `${nameOf(coin)}, ${SIDE[side]}` : nameOf(coin)
const Coin = ({ of: { coin }, side }: { of: Round; side?: Side | undefined }) => (
  <Badged Icon={side === 'up' ? Up : side === 'down' ? Down : Ticket}>
    <ThingLogo of={{ id: thingOf(coin), code: coin }} plain />
  </Badged>
)
/** One that's long or short on a coin: its logo, and the way it goes. */
const Traded = ({ of: { on, long } }: { of: Pick<Which, 'on' | 'long'> }) => (
  <Badged Icon={long ? Up : Down}>
    <ThingLogo of={{ id: thingIdOf(on), code: on }} plain />
  </Badged>
)
type Does = NonNullable<Row['trade']>['does']
/** What was done with it, once it's done. An opening only says when. */
export const TRADED: Record<Does, () => string | undefined> = {
  open: () => undefined,
  add: () => t`Money added`,
  set: () => t`Stop or profit changed`,
  close: () => ENDS.self,
  undo: () => t`Taken back`,
  'by-itself': () => ENDS.self,
}
const TRADING: Record<Exclude<Does, 'by-itself'>, () => string> = {
  open: () => t`Opening`,
  add: () => t`Adding money`,
  set: () => t`Changing it`,
  close: () => t`Closing`,
  undo: () => t`Taking it back`,
}
export const roundOf = (r: Row) => (r.round ? roundIn(r.round.name) : undefined)
/** When it runs. With its day, unless that's today or stands over it. */
export const runsAt = (of: Round, now: number, under?: boolean) => {
  const at = of.start * 1_000
  return under || isDay(at, now) ? timesOf(of) : `${day(at, 'short')} · ${timesOf(of)}`
}

/** Its name on its own, with the coin when that's the point of it. */
/** Where it went by a vault's own name, and what was done with the pool. */
const earned = (does: Earn['does'], vault: Earn['vault']) =>
  !vault
    ? DID[does]
    : vault === 'pot'
      ? goesIn(does)
        ? t`Into the pot`
        : t`Out of the pot`
      : goesIn(does)
        ? t`Into ${'Gami'}`
        : t`Out of ${'Gami'}`
export const named = (r: Row) =>
  r.does
    ? earned(r.does, r.vault)
    : r.trade?.does === 'undo'
      ? SAYS.trade
      : r.kind === 'coin-added' && r.coin
        ? t`${r.coin.code} added`
        : r.kind === 'coin-gone' && r.coin
          ? t`${r.coin.code} removed`
          : r.again
            ? t`Locked again`
            : SAYS[r.kind]

const DAY = 86_400_000

/** `under`: the heading over it already says which day, when that's in the last week. */
export function when(at: number, now = Date.now(), under?: boolean) {
  if (now - at < 3_600_000) return capital(ago(at, now))
  const midnight = new Date(now).setHours(0, 0, 0, 0)
  if (under && at >= weekOf(now)) return clock(at, at)
  if (at >= midnight) return t`Today, ${clock(at, now)}`
  return at >= midnight - DAY ? t`Yesterday, ${clock(at, at)}` : day(at, 'short')
}

/** The mark a row carries, and its receipt when no coin is part of it. */
export function markOf(r: Row, size: number) {
  if (cameIn(r)) return <ArrowDown size={size} />
  if (r.kind === 'sent' || r.kind === 'left') return <ArrowUp size={size} />
  if (r.kind === 'coin-added') return <Plus size={size} />
  if (r.kind === 'coin-gone') return <Minus size={size} />
  if (r.kind === 'earn') return <Percent size={size} />
  if (r.kind === 'bet' || r.kind === 'paid-out') return <Ticket size={size} />
  if (r.kind === 'trade' || r.kind === 'trade-back') return <Trend size={size} />
  if (r.kind === 'picked-up' || r.kind === 'back') return <ArrowDown size={size} />
  if (['swapped', 'offer', 'offer-ended', 'pool'].includes(r.kind)) return <Repeat size={size} />
  return r.kind === 'app' ? <Globe size={size} /> : <ShieldTick size={size} />
}

interface Said {
  /** An icon, or a picture that needs no ground under it. */
  mark?: ReactNode
  picture?: ReactNode
  title: ReactNode
  note: ReactNode
  /** What it comes to, and whether that came or went. What only changed its place has no colour. */
  end?: string | false | undefined
  tone?: 'in' | 'out' | 'quiet' | undefined
  /** What was given for it. */
  gave?: string | undefined
}
function Line({ mark, picture, title, note, end, tone, gave, onPress }: Said & { onPress: () => void }) {
  const hide = useHide()
  return (
    <button type="button" className="sc-row" onClick={onPress}>
      {picture ?? <span className="sc-mark">{mark}</span>}
      <span className="sc-what">
        <b>{title}</b>
        <small>{note}</small>
      </span>
      {end && (
        <span className="wl-worth">
          <b data-tone={tone}>{hide(end)}</b>
          {gave && <small>{hide(gave)}</small>}
        </span>
      )}
    </button>
  )
}

/** Which way it went is in the sign and the colour. Whoever hears it is told in a word. */
const Who = ({ word, name }: { word: string; name: string }) => (
  <>
    <span className="sr-only">{word} </span>
    {name}
  </>
)

/** It's true while it's happening, once it's over, and if it never does. */
const intoWhat = (gave: { code: string }, got: { code: string }) => t`${gave.code} to ${got.code}`

function mine(
  a: Action,
  name: string,
  known: string | undefined,
  now: number,
  under?: boolean,
  notes?: boolean,
): Said {
  const { what: w } = a
  const swap = w.kind === 'swap' ? w : undefined
  const pool = w.kind === 'earn' ? w : undefined
  const bet = w.kind === 'bet' ? w : undefined
  const trade = w.kind === 'trade' ? w : undefined
  const back = trade?.does === 'close' || trade?.does === 'undo'
  const sum =
    w.kind === 'give'
      ? itemName(w.item)
      : ltr(
          `${brief(fromUnits(swap ? gave(swap, a.end) : bet ? spent(bet, a.end) : trade && !back ? spent(trade, a.end) : BigInt(w.amount)))} ${w.coin.code}`,
        )
  // It never left, or it's home again.
  const stayed = trade?.does === 'set' ? {} : { end: sum, tone: 'quiet' as const }
  const link = w.kind === 'send' && !!w.link
  const over = a.state === 'done'
  const title = pool ? (
    over || pool.vault ? (
      earned(pool.does, pool.vault)
    ) : (
      DO[pool.does]
    )
  ) : swap ? (
    intoWhat(swap.coin, swap.into)
  ) : bet ? (
    onRound(bet.round, bet.side)
  ) : trade ? (
    titleOf(trade)
  ) : link ? (
    byLink()
  ) : (
    <Who word={t`To`} name={w.kind === 'out' ? placeName(w.there) : name} />
  )
  // Its approval still works for a moment, so it isn't called failed yet.
  if (needsLastLook(a)) {
    const { title: note } = wayOn(a, now) === 'retry' ? ON_ITS_WAY.unsent : ON_ITS_WAY.still
    return { mark: <AlertCircle size={20} />, title, note, ...stayed }
  }
  if (a.state === 'failed')
    return { mark: <AlertCircle size={20} />, title, note: t`Didn’t go through`, ...stayed }
  if (a.state === 'halfway' && a.stuck)
    return { mark: <AlertCircle size={20} />, title, note: t`They didn’t take it`, ...stayed }
  if (a.back)
    return { mark: <ArrowDown size={20} />, title: SAYS.back, note: when(a.at, now, under), ...stayed }
  const running = isRunning(a)
  // The history says what became of it, and takes this line over a few seconds from now.
  const waits = link && !running && !a.emptied
  const came = running
    ? undefined
    : swap
      ? `${brief(fromUnits(BigInt(a.end?.got ?? swap.gets)))} ${swap.into.code}`
      : back
        ? sum
        : pool && !goesIn(pool.does) && `${brief(fromUnits(moved(pool, a.end?.got)))} ${pool.coin.code}`
  const went = pool && !running ? ltr(`${brief(fromUnits(moved(pool, a.end?.got)))} ${pool.coin.code}`) : sum
  const paid = paidTo(w)
  /** Another coin paid for it, so what went in never lay in their wallet. */
  const turned = !!pool?.pays && !pool.pays.own
  return {
    mark: running ? <Spinner /> : waits ? <Link size={20} /> : <ArrowUp size={20} />,
    picture:
      running || waits ? undefined : pool ? (
        <Badged id={pool.coin.id} Icon={Grown} />
      ) : swap ? (
        <Badged id={swap.into.id} Icon={Swap} />
      ) : bet ? (
        <Coin of={bet.round} side={bet.side} />
      ) : trade ? (
        <Traded of={trade} />
      ) : w.kind !== 'out' && paid ? (
        <Paid in={w.kind === 'give' ? undefined : w.coin.id}>
          <Face of={paid} name={known} />
        </Paid>
      ) : undefined,
    title,
    note: running
      ? a.state === 'checking'
        ? t`Still checking`
        : pool
          ? DOING[pool.does]
          : swap
            ? t`Swapping`
            : bet
              ? t`Going in`
              : trade
                ? TRADING[trade.does]()
                : w.kind === 'out' && a.state === 'halfway'
                  ? t`On its way`
                  : t`Sending`
      : waits
        ? untaken()
        : bet
          ? runsAt(bet.round, now, under)
          : trade
            ? doneAt(TRADED[trade.does](), when(a.at, now, under))
            : noted(when(a.at, now, under), (under || notes) && w.kind === 'send' ? w.memo : undefined),
    // What's still coming from the pool isn't theirs to spend yet.
    end:
      trade?.does === 'set'
        ? undefined
        : w.kind === 'give' || (running && (back || (pool && !goesIn(pool.does))))
          ? sum
          : ltr(came ? `+${came}` : turned ? went : `−${went}`),
    tone: pool || w.kind === 'give' ? undefined : came ? 'in' : 'out',
    gave: swap && !running ? ltr(`−${sum}`) : pool && !running ? besides(pool, a.end) : undefined,
  }
}

/** The other coin that moved: what paid for it, or what stood behind a loan and came home. */
const besides = (w: Earn, end: Action['end']) => {
  const said = (units: bigint, code: string) => `${brief(fromUnits(units))} ${code}`
  if (w.pays) return ltr(`−${said(paidIn(w, end).units, w.pays.coin.code)}`)
  return w.home && ltr(`+${said(BigInt(w.home.gets ?? w.home.amount), w.home.coin.code)}`)
}
const doneAt = (what: string | undefined, at: string) => (what ? `${what} · ${at}` : at)
/** With what they wrote on it. An exchange's number says nothing to anyone, and a stranger's words aren't repeated. */
const noted = (at: string, memo?: Memo) => (memo?.kind === 'text' ? `${at} · ${memo.value}` : at)
const isDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString()
const byLink = () => t`By link`
const untaken = () => t`Not taken yet`

function past(
  { row: r, stranger }: Extract<Item, { from: 'stellar' }>,
  called: Called,
  names: (address: string) => string | undefined,
  now: number,
  under?: boolean,
  notes?: boolean,
  which?: Which,
): Said {
  const came = cameIn(r)
  const round = roundOf(r)
  /** Another coin paid for all of it. */
  const turned = !r.also && r.into
  const { coin, amount } = turned || r
  const money = amount && Number(amount) > 0
  const sum = r.item
    ? r.item.strange
      ? t`Collectible`
      : itemName(r.item)
    : money && `${brief(amount)} ${coin?.code}`
  const sign =
    r.item || r.halfway
      ? ''
      : turned
        ? ''
        : r.does
          ? goesIn(r.does)
            ? '−'
            : '+'
          : came || r.gave || r.kind === 'paid-out' || r.kind === 'trade-back'
            ? '+'
            : r.kind === 'sent' || r.kind === 'bet' || r.kind === 'trade'
              ? '−'
              : ''
  const link = came ? undefined : r.link
  return {
    mark: link?.state === 'open' ? <Link size={20} /> : markOf(r, 20),
    picture:
      link?.state === 'open' || r.across ? undefined : r.does && coin ? (
        <Badged id={coin.id} Icon={Grown} />
      ) : r.gave && r.coin ? (
        <Badged id={r.coin.id} Icon={Swap} />
      ) : round ? (
        <Coin of={round} side={r.round?.side} />
      ) : which ? (
        <Traded of={which} />
      ) : r.who && (came || r.kind === 'sent') ? (
        <Paid in={r.item ? undefined : r.coin?.id}>
          <Face of={r.who} name={names(r.who)} />
        </Paid>
      ) : (r.kind === 'coin-added' || r.kind === 'coin-gone') && r.coin ? (
        <Badged id={r.coin.id} Icon={r.kind === 'coin-gone' ? Minus : Plus} />
      ) : undefined,
    title:
      link && r.kind === 'sent' ? (
        byLink()
      ) : r.across ? (
        <Who word={came ? t`From` : t`To`} name={placeName(r.across.id)} />
      ) : r.who && (came || r.kind === 'sent') ? (
        <Who word={came ? t`From` : t`To`} name={called(r.who)} />
      ) : r.gave && r.coin && !r.does ? (
        intoWhat(r.gave.coin, r.coin)
      ) : round ? (
        onRound(round, r.round?.side)
      ) : which ? (
        titleOf(which)
      ) : (
        named(r)
      ),
    note: r.halfway ? (
      t`Not there yet`
    ) : r.unsure ? (
      t`Not confirmed yet`
    ) : link?.state === 'open' ? (
      untaken()
    ) : link?.state === 'taken' ? (
      t`Taken. ${when(link.over ?? r.at, now, under && isDay(link.over ?? r.at, r.at))}`
    ) : stranger ? (
      <>
        <Trans>Stranger</Trans>
        <span className="wl-same"> · {clock(r.at, now)}</span>
      </>
    ) : round && !r.unsure ? (
      r.kind === 'paid-out' ? (
        `${SAYS['paid-out']} · ${runsAt(round, now, true)}`
      ) : (
        runsAt(round, now, under)
      )
    ) : r.trade ? (
      doneAt(
        r.kind === 'trade' && r.trade.does === 'close'
          ? t`Told to close`
          : r.kind === 'trade-back' && r.trade.does !== 'undo' && which?.ended
            ? ENDS[which.ended.why]
            : TRADED[r.trade.does](),
        when(r.at, now, under),
      )
    ) : (
      noted(
        when(r.at, now, under),
        (under || notes) && (r.kind === 'sent' || names(r.who ?? '')) ? r.memo : undefined,
      )
    ),
    end: sum && (r.kind === 'back' || r.unsure ? sum : ltr(`${sign}${sum}`)),
    tone: r.kind === 'back' || r.unsure ? 'quiet' : r.does || !sign ? undefined : sign === '+' ? 'in' : 'out',
    gave: r.unsure ? undefined : (withIt(r) ?? undefined),
  }
}

/** The other coin in one line of it: what a swap took, what paid for lending, or what came home with a loan's end. */
const withIt = (r: Row) => {
  const said = (sign: string, x: { coin: { code: string }; amount?: string | undefined }) =>
    ltr(`${sign}${brief(x.amount ?? '0')} ${x.coin.code}`)
  if (!r.does) return r.gave && said('−', r.gave)
  if (r.into && r.coin && !r.also) return said('−', { coin: r.coin, amount: r.amount })
  return r.home ? said('+', r.home) : r.also && said('−', r.also)
}

interface One {
  item: Item
  called: Called
  names: (address: string) => string | undefined
  now: number
  under?: boolean
  /** With what was written on it. */
  notes?: boolean
  /** Which trade it's about, for a line that doesn't say it itself. */
  which?: ((r: Row) => Which | undefined) | undefined
}
/** After two days a line says its date, which the clock can't change. So an old one is drawn once. */
const same = (a: One, b: One) =>
  a.called === b.called &&
  a.names === b.names &&
  a.which === b.which &&
  (a.now === b.now || a.now - a.item.at > 2 * DAY) &&
  (a.item.from === 'here'
    ? b.item.from === 'here' && a.item.action === b.item.action
    : b.item.from === 'stellar' && a.item.row === b.item.row && a.item.stranger === b.item.stranger)

/** Opens its receipt, or follows it while it's on its way. */
export function useReceiptOf() {
  const open = useOpen()
  const follow = useFollow()
  const { id: of } = useSaved()
  return (i: Item) =>
    i.from === 'here'
      ? follow(i.id)
      : // The row goes along: it may be on a page of the history that a reload doesn't bring back.
        open(`/activity/${encodeURIComponent(i.id)}`, { row: i.row, of })
}

/** Who it's for may only be known from the moment their address was looked up. */
function Mine({
  action: a,
  names,
  now,
  under,
  notes,
}: Pick<One, 'names' | 'now' | 'under' | 'notes'> & { action: Action }) {
  const to = paidTo(a.what)
  const name = useNameOf(to)
  const follow = useFollow()
  return <Line {...mine(a, name, names(to), now, under, notes)} onPress={() => follow(a.id)} />
}

/** What one between two people comes to, for a list that says with its sides who paid. */
export function useSaid() {
  const called = useCalled()
  const names = useNames()
  const now = useNow(10_000)
  return (i: Item) => {
    const { end, tone, note } =
      i.from === 'here' ? mine(i.action, '', undefined, now) : past(i, called, names, now)
    return { end, tone, note }
  }
}

function Past({
  item: i,
  called,
  names,
  now,
  under,
  notes,
  which,
}: One & { item: Extract<Item, { from: 'stellar' }> }) {
  const receipt = useReceiptOf()
  return <Line {...past(i, called, names, now, under, notes, which?.(i.row))} onPress={() => receipt(i)} />
}

const Happened = memo(
  ({ item, ...rest }: One) =>
    item.from === 'here' ? <Mine {...rest} action={item.action} /> : <Past {...rest} item={item} />,
  same,
)

/** The money that opened a wallet is only money coming in, until Stellar's own history says what it did. */
export const kindOf = (r: Row) => (cameIn(r) ? 'came' : r.kind)
/**
 * What our live line told us gets another id once Stellar's own history has it, and it's still the same line. One
 * transaction can pay twice, so the second one is told apart.
 */
export function withKeys(items: Item[]): [string, Item][] {
  const times = new Map<string, number>()
  return items.map((i) => {
    const id = i.from === 'here' ? i.id : `${i.row.hash} ${kindOf(i.row)} ${i.row.coin?.id ?? ''}`
    const n = (times.get(id) ?? 0) + 1
    times.set(id, n)
    return [`${id} ${n}`, i]
  })
}

/** A list of them, however long. Names are looked up once for all of it, not by every line. */
export function Rows({
  items,
  many,
  notes,
  look,
}: {
  items: Item[]
  /** What was written on it stands beside the day. */
  notes?: boolean
  /** Long enough that lines out of sight shouldn't be laid out. Each has its day over it. */
  many?: boolean
  look?: (i: Item, n: number) => string
}) {
  const called = useCalled()
  const names = useNames()
  const now = useNow(10_000)
  const which = useWhich(items)
  return (
    <ul className={many ? 'wl-many' : undefined}>
      {withKeys(items).map(([key, i], n) => (
        <li key={key} className={look?.(i, n)}>
          <Happened item={i} {...{ called, names, now, which }} under={many} notes={notes} />
        </li>
      ))}
    </ul>
  )
}
