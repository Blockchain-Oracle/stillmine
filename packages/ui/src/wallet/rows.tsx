/** One line of what happened. The same line in Home's Latest and in Activity, from the moment of approval. */
import { type Action, isRunning } from '@stillmine/core/flow'
import { fromUnits } from '@stillmine/core/money'
import type { Item } from '@stillmine/core/read/activity'
import { cameIn } from '@stillmine/core/read/arrivals'
import type { Row } from '@stillmine/core/read/rows'
import { clock } from '@stillmine/core/read/view'
import { ago, called } from '@stillmine/core/words'
import type { ReactNode } from 'react'
import { AlertCircle, ArrowDown, ArrowUp, Globe, Plus, Repeat, ShieldTick } from '../icons.tsx'
import { Spinner } from '../parts.tsx'
import { brief } from './pieces.tsx'
import type { Showing } from './sheets.tsx'

/** What a row is called when it isn't money going to or from someone. */
export const SAYS: Record<Row['kind'], string> = {
  received: 'Received',
  sent: 'Sent',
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
  pool: 'Trading pool',
  app: 'Used an app',
}

/** Its name on its own, with the coin when that's the point of it. */
export const named = (r: Row) => (r.kind === 'coin-added' && r.coin ? `${r.coin.code} added` : SAYS[r.kind])

export function when(at: number, now = Date.now()) {
  if (now - at < 3_600_000) return ago(at, now).replace(/^a/, 'A')
  const d = new Date(at)
  return d.toDateString() === new Date(now).toDateString()
    ? `Today, ${clock(at, now)}`
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/** The mark a row carries, and its receipt when no coin is part of it. */
export function markOf(r: Row, size: number) {
  if (cameIn(r)) return <ArrowDown size={size} />
  if (r.kind === 'sent') return <ArrowUp size={size} />
  if (r.kind === 'coin-added') return <Plus size={size} />
  if (r.kind === 'picked-up') return <ArrowDown size={size} />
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

const Who = ({ word, of }: { word: 'To' | 'From'; of: string }) => (
  <>
    <span className="wl-word">{word} </span>
    {called(of)}
  </>
)

function mine(a: Action) {
  const sum = `${brief(fromUnits(BigInt(a.what.amount)))} ${a.what.coin.code}`
  if (a.state === 'failed')
    return {
      mark: <AlertCircle size={18} />,
      title: <Who word="To" of={a.what.to} />,
      note: 'Didn’t go through',
      end: <span className="text-soft">{sum}</span>,
    }
  const running = isRunning(a)
  return {
    mark: running ? <Spinner /> : <ArrowUp size={18} />,
    title: <Who word="To" of={a.what.to} />,
    note: running ? (a.state === 'checking' ? 'Still checking' : 'Sending') : when(a.at),
    end: `−${sum}`,
  }
}

function past(r: Row) {
  const came = cameIn(r)
  const money = r.amount && Number(r.amount) > 0
  return {
    mark: markOf(r, 18),
    title: r.who && (came || r.kind === 'sent') ? <Who word={came ? 'From' : 'To'} of={r.who} /> : named(r),
    note: when(r.at),
    end: money && `${came ? '+' : r.kind === 'sent' ? '−' : ''}${brief(r.amount ?? '0')} ${r.coin?.code}`,
  }
}

export const Happened = ({ item: i, show }: { item: Item; show: (s: Showing) => void }) =>
  i.from === 'here' ? (
    <Line {...mine(i.action)} onPress={() => show({ kind: 'action', id: i.id })} />
  ) : (
    <Line {...past(i.row)} onPress={() => show({ kind: 'receipt', row: i.row })} />
  )
