/** One line of what happened. The same line in Home's Latest and in Activity, from the moment of approval. */
import { type Action, isRunning } from '@stillmine/core/flow'
import { fromUnits } from '@stillmine/core/money'
import type { Item } from '@stillmine/core/read/activity'
import { cameIn } from '@stillmine/core/read/arrivals'
import type { Row } from '@stillmine/core/read/rows'
import { clock } from '@stillmine/core/read/view'
import { ago } from '@stillmine/core/words'
import { memo, type ReactNode } from 'react'
import { AlertCircle, ArrowDown, ArrowUp, Globe, Plus, Repeat, ShieldTick } from '../icons.tsx'
import { Spinner } from '../parts.tsx'
import { type Called, useCalled, useNow } from './bindings.tsx'
import { brief, itemName } from './pieces.tsx'
import type { Showing } from './sheets.tsx'

/** What a row is called when it isn't money going to or from someone. */
export const SAYS: Record<Row['kind'], string> = {
  received: 'Received',
  sent: 'Sent',
  left: 'Left this wallet',
  opened: 'Wallet opened',
  protected: 'Made quantum-safe',
  'coin-added': 'Coin added',
  security: 'Security changed',
  allowed: 'Permission given',
  ended: 'Permission ended',
  offer: 'Offer placed',
  'offer-ended': 'Offer cancelled',
  swapped: 'Swapped',
  'picked-up': 'Picked up money',
  back: 'Came back',
  pool: 'Trading pool',
  app: 'Used an app',
}

/** Its name on its own, with the coin when that's the point of it. */
export const named = (r: Row) => (r.kind === 'coin-added' && r.coin ? `${r.coin.code} added` : SAYS[r.kind])

const DAY = 86_400_000
const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })

export function when(at: number, now = Date.now()) {
  if (now - at < 3_600_000) return ago(at, now).replace(/^a/, 'A')
  const midnight = new Date(now).setHours(0, 0, 0, 0)
  if (at >= midnight) return `Today, ${clock(at, now)}`
  return at >= midnight - DAY ? `Yesterday, ${clock(at, at)}` : date.format(new Date(at))
}

/** The mark a row carries, and its receipt when no coin is part of it. */
export function markOf(r: Row, size: number) {
  if (cameIn(r)) return <ArrowDown size={size} />
  if (r.kind === 'sent' || r.kind === 'left') return <ArrowUp size={size} />
  if (r.kind === 'coin-added') return <Plus size={size} />
  if (r.kind === 'picked-up' || r.kind === 'back') return <ArrowDown size={size} />
  if (['swapped', 'offer', 'offer-ended', 'pool'].includes(r.kind)) return <Repeat size={size} />
  return r.kind === 'app' ? <Globe size={size} /> : <ShieldTick size={size} />
}

const Line = ({
  mark,
  title,
  note,
  end,
  onPress,
}: {
  mark: ReactNode
  title: ReactNode
  note: ReactNode
  end?: ReactNode
  onPress: () => void
}) => (
  <button type="button" className="wl-row" onClick={onPress}>
    <span className="wl-mark">{mark}</span>
    <span className="wl-name">
      {title}
      <small>{note}</small>
    </span>
    {end && <span className="wl-sum">{end}</span>}
  </button>
)

const Who = ({ word, name }: { word: 'To' | 'From'; name: string }) => (
  <>
    <span className="wl-word">{word} </span>
    {name}
  </>
)

function mine(a: Action, called: Called, now: number) {
  const { what: w } = a
  const sum = w.kind === 'give' ? itemName(w.item) : `${brief(fromUnits(BigInt(w.amount)))} ${w.coin.code}`
  // It never left, or it's home again.
  const stayed = <span className="text-soft">{sum}</span>
  const title = <Who word="To" name={called(w.to)} />
  if (a.state === 'failed')
    return { mark: <AlertCircle size={18} />, title, note: 'Didn’t go through', end: stayed }
  if (a.state === 'halfway' && a.stuck)
    return { mark: <AlertCircle size={18} />, title, note: 'They didn’t take it', end: stayed }
  if (a.back) return { mark: <ArrowDown size={18} />, title: SAYS.back, note: when(a.at, now), end: stayed }
  const running = isRunning(a)
  return {
    mark: running ? <Spinner /> : <ArrowUp size={18} />,
    title,
    note: running ? (a.state === 'checking' ? 'Still checking' : 'Sending') : when(a.at, now),
    end: w.kind === 'give' ? sum : `−${sum}`,
  }
}

function past({ row: r, stranger }: Extract<Item, { from: 'stellar' }>, called: Called, now: number) {
  const came = cameIn(r)
  const money = r.amount && Number(r.amount) > 0
  const sum = r.item
    ? r.item.strange
      ? 'Collectible'
      : itemName(r.item)
    : money && `${brief(r.amount ?? '0')} ${r.coin?.code}`
  const sign = r.item || r.halfway ? '' : came ? '+' : r.kind === 'sent' ? '−' : ''
  return {
    mark: markOf(r, 18),
    title:
      r.who && (came || r.kind === 'sent') ? (
        <Who word={came ? 'From' : 'To'} name={called(r.who)} />
      ) : (
        named(r)
      ),
    note: r.halfway ? (
      'Not there yet'
    ) : r.unsure ? (
      'Not confirmed yet'
    ) : stranger ? (
      <>
        Stranger<span className="wl-same"> · {clock(r.at, now)}</span>
      </>
    ) : (
      when(r.at, now)
    ),
    end: sum && (r.kind === 'back' || r.unsure ? <span className="text-soft">{sum}</span> : `${sign}${sum}`),
  }
}

interface One {
  item: Item
  called: Called
  now: number
  show: (s: Showing) => void
}
/** After two days a line says its date, which the clock can't change. So an old one is drawn once. */
const same = (a: One, b: One) =>
  a.show === b.show &&
  a.called === b.called &&
  (a.now === b.now || a.now - a.item.at > 2 * DAY) &&
  (a.item.from === 'here'
    ? b.item.from === 'here' && a.item.action === b.item.action
    : b.item.from === 'stellar' && a.item.row === b.item.row && a.item.stranger === b.item.stranger)

const Happened = memo(
  ({ item: i, called, now, show }: One) =>
    i.from === 'here' ? (
      <Line {...mine(i.action, called, now)} onPress={() => show({ kind: 'action', id: i.id })} />
    ) : (
      <Line {...past(i, called, now)} onPress={() => show({ kind: 'receipt', row: i.row })} />
    ),
  same,
)

/** A list of them, however long. Names are looked up once for all of it, not by every line. */
export function Rows({
  items,
  show,
  many,
  keyOf = (i) => i.id,
  look,
}: {
  items: Item[]
  show: (s: Showing) => void
  /** Long enough that lines out of sight shouldn't be laid out. */
  many?: boolean
  keyOf?: (i: Item) => string
  look?: (i: Item, n: number) => string
}) {
  const called = useCalled()
  const now = useNow(10_000)
  return (
    <ul className={many ? 'wl-many' : undefined}>
      {items.map((i, n) => (
        <li key={keyOf(i)} className={look?.(i, n)}>
          <Happened item={i} called={called} now={now} show={show} />
        </li>
      ))}
    </ul>
  )
}
