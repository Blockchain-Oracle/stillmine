/**
 * What somebody did, out of Stellar's public record, and what came of it. Nothing here is anybody's word: every line is
 * a transaction that landed, with what the coin cost that minute.
 */

import { MARKET, NETWORKS, type NetworkId, USDC } from '@stillmine/core/config'
import { type Did, type Results, resultsOf } from '@stillmine/core/market/results'
import { type History, readHistory } from '@stillmine/core/read/home'
import { pocketOn } from '@stillmine/core/read/pocket'
import type { Row } from '@stillmine/core/read/rows'
import { endsAt, roundIn, roundName } from '@stillmine/core/rounds/check'
import { isMoney } from '@stillmine/core/social'
import { thingIdOf } from '@stillmine/core/trade/check'
import type { Ended } from '@stillmine/core/trade/ended'
import { readTrades, type Trades } from '@stillmine/core/trade/read'
import { costThen, endedOf, pricesIn, thingNamed } from '../market/read.ts'
import { people } from './store.ts'

const DAY = 86_400
/** How far back it looks the first time: long enough to know what somebody paid for what they sell this month. */
const BACK = 90 * DAY
const PAGES = 40
/** Ended trades that are read. */
const ENDED = 500
/** Seconds after a round until one that paid nothing is a lost one. Paying can take a while. */
const PAID = 900

/** One line of theirs, as it's kept. Amounts are text, because it's written down. */
type Kept =
  | { is: 'swap'; id: string; at: number; hash: string; gave: Amount; got: Amount; worth: Worth }
  | { is: 'sent'; at: number; coin: string; units: string; worth: number }
  | { is: 'bet'; at: number; hash: string; round: string; up: boolean; put: number }
  | { is: 'paid'; at: number; round: string; back: number }
  | { is: 'opened'; at: number; hash: string; coin: string; up: boolean; times: number }
interface Amount {
  coin: string
  units: string
}
interface Worth {
  gave?: number
  got?: number
}

const units = (text: string) => {
  const [whole = '0', part = ''] = text.split('.')
  return String(BigInt(whole + part.padEnd(7, '0').slice(0, 7)))
}
const cents = (text: string) => Math.round(Number(text) * 100)
/** What the one list calls a coin of this network. Nothing for one that isn't on it. */
const named = (network: NetworkId, coin: string): string | undefined => {
  const real = coin === 'native' || network === 'mainnet' ? coin : MARKET.same[coin]
  return real === USDC.mainnet ? real : real && thingNamed(real)?.id
}

/** What a row of the history means for their results. Most mean nothing. */
export function keptOf(network: NetworkId, r: Row, cost = costThen): Kept[] {
  // The history counts in milliseconds, and everything about prices in seconds.
  const at = Math.floor(r.at / 1_000)
  const worth = (coin: string | undefined, amount: string) => {
    const usd = coin && cost(coin, at)
    return usd ? Math.round(Number(amount) * usd * 100) : undefined
  }
  const { id, hash } = r
  const coin = r.coin && named(network, r.coin.id)
  /** It left, so whatever trade it belonged to is over. */
  const left = (a: { coin: { id: string }; amount: string }): Kept[] => {
    const which = named(network, a.coin.id)
    const w = worth(which, a.amount)
    return which && !isMoney(which) && w !== undefined
      ? [{ is: 'sent', at, coin: which, units: units(a.amount), worth: w }]
      : []
  }
  if (r.kind === 'swapped' && r.coin && r.amount && r.gave) {
    const gave = named(network, r.gave.coin.id)
    const [a, b] = [worth(gave, r.gave.amount), worth(coin, r.amount)]
    // For a coin that isn't on the list it only went away.
    if (!coin) return left(r.gave)
    // And with one, what they got cost what it was worth.
    const from = gave
      ? { coin: gave, units: units(r.gave.amount) }
      : b && { coin: USDC.mainnet, units: `${b}00000` }
    if (!from) return []
    return [
      {
        ...{ is: 'swap', id, at, hash, gave: from, got: { coin, units: units(r.amount) } },
        worth: {
          ...((gave ? a : b) !== undefined && { gave: gave ? a : b }),
          ...(b !== undefined && { got: b }),
        },
      } as Kept,
    ]
  }
  if (!r.amount || !r.coin) return []
  const gone = () => left({ coin: r.coin as { id: string }, amount: r.amount as string })
  if (r.kind === 'sent') return gone()
  if (r.kind === 'bet' && r.round?.puts && r.round.side)
    return [
      { is: 'bet', at, hash, round: r.round.name, up: r.round.side === 'up', put: cents(r.round.puts) },
      ...gone(),
    ]
  if (r.kind === 'paid-out' && r.round)
    return [{ is: 'paid', at, round: r.round.name, back: cents(r.amount) }]
  if (r.kind === 'trade') {
    const { does, on, long = true, times = 1 } = r.trade ?? {}
    const opened: Kept[] =
      does === 'open' && on ? [{ is: 'opened', at, hash, coin: thingIdOf(on), up: long, times }] : []
    return [...opened, ...gone()]
  }
  return []
}

/** Reads what's new since the last time, the newest first, and writes it down in one go or not at all. */
export async function learn(
  network: NetworkId,
  address: string,
  read: (before?: string) => Promise<History> = (before) => readHistory(NETWORKS[network], address, before),
) {
  const known = people.reached(network, address)
  const rows: Row[] = []
  const oldest = Date.now() - BACK * 1_000
  let before: string | undefined
  for (let page = 0; page < PAGES; page++) {
    const { rows: more, more: next } = await read(before)
    const upTo = more.findIndex((r) => r.id === known || r.at < oldest)
    rows.push(...(upTo < 0 ? more : more.slice(0, upTo)))
    if (upTo >= 0 || !next) break
    before = next
  }
  // One transaction can be more than one line, and all of them stand at the same place in the history.
  const seen = new Map<string, number>()
  const list = rows.flatMap((r) =>
    keptOf(network, r).map((said) => {
      const n = seen.get(r.id) ?? 0
      seen.set(r.id, n + 1)
      return { id: `${r.id} ${n}`, at: said.at, said }
    }),
  )
  people.learn(network, address, list, rows[0]?.id ?? known ?? '')
}

/** What they did, as the sums want it. `open`: their longs and shorts as the market has them now. */
export function didOf(
  kept: readonly Kept[],
  ended: readonly Ended[],
  open: Trades['open'],
  now: number,
): Did[] {
  const did: Did[] = []
  const rounds = new Map<
    string,
    { up: number; down: number; back: number; at: number; hash: string; paid?: number }
  >()
  const opened: Extract<Kept, { is: 'opened' }>[] = []
  for (const k of kept) {
    if (k.is === 'swap') {
      const { is: _, gave, got, ...rest } = k
      did.push({
        ...{ kind: 'swap', ...rest },
        ...{ gave: { ...gave, units: BigInt(gave.units) }, got: { ...got, units: BigInt(got.units) } },
      })
    } else if (k.is === 'sent') did.push({ ...k, kind: 'sent', units: BigInt(k.units) })
    else if (k.is === 'opened') opened.push(k)
    else {
      const r = rounds.get(k.round) ?? { up: 0, down: 0, back: 0, at: k.at, hash: '' }
      if (k.is === 'paid') Object.assign(r, { back: r.back + k.back, paid: k.at })
      else {
        r[k.up ? 'up' : 'down'] += k.put
        if (!r.hash) Object.assign(r, { at: k.at, hash: k.hash })
      }
      rounds.set(k.round, r)
    }
  }
  for (const [name, r] of rounds) {
    const round = roundIn(name)
    const put = r.up + r.down
    if (!round || !put) continue
    const over = r.paid !== undefined || now > endsAt(round) + PAID
    // Everybody got back what they put in, so nobody won or lost.
    if (r.paid !== undefined && r.back === put) continue
    const [from, to] = [round.start, endsAt(round)].map((at) => pricesIn(round.coin, at, at)[0]?.[1])
    did.push({
      ...{ kind: 'round', id: roundName(round), coin: thingIdOf(round.coin), up: r.up >= r.down },
      ...{ minutes: round.minutes, put, back: r.back, opened: r.at, hash: r.hash },
      ...{ from, to: over ? to : undefined, closed: over ? Math.max(endsAt(round), r.at) : undefined },
    })
  }

  // A trade can close in parts, and each says what was in it. Together they're one.
  const trades = new Map<string, Ended[]>()
  for (const e of ended) trades.set(`${e.by} ${e.id}`, [...(trades.get(`${e.by} ${e.id}`) ?? []), e])
  /** The market forgets when one was opened. Their own approval says it. */
  const start = (coin: string, up: boolean, until: number) => {
    const i = opened.findLastIndex((o) => o.coin === coin && o.up === up && o.at <= until)
    return i < 0 ? undefined : opened.splice(i, 1)[0]
  }
  const dollars = (n: bigint | string) => Math.round(Number(n) / 1e5)
  for (const o of open) {
    const [coin, parts] = [thingIdOf(o.on), trades.get(`${o.by} ${o.id}`) ?? []]
    trades.delete(`${o.by} ${o.id}`)
    const from = start(coin, o.long, now)
    did.push({
      ...{ kind: 'perp', id: `${o.by}-${o.id}`, coin, up: o.long, times: o.times, put: dollars(o.put) },
      ...{ back: parts.reduce((n, e) => n + dollars(e.back), 0), from: Number(o.from) / 1e7 },
      ...{ opened: o.since ?? from?.at ?? now, hash: from?.hash ?? '' },
    })
  }
  const last = [...trades.values()].map((list) => [...list].sort((a, b) => a.at - b.at))
  for (const list of last.sort((a, b) => (b.at(-1)?.at ?? 0) - (a.at(-1)?.at ?? 0))) {
    const [one, end] = [list[0], list.at(-1)]
    if (!one || !end) continue
    const coin = thingIdOf(one.on)
    const from = start(coin, one.long, one.at)
    did.push({
      ...{ kind: 'perp', id: `${one.by}-${one.id}`, coin, up: one.long, times: one.times },
      ...{
        put: list.reduce((n, e) => n + dollars(e.put), 0),
        back: list.reduce((n, e) => n + dollars(e.back), 0),
      },
      ...{ from: Number(one.from) / 1e7, to: end.price ? Number(end.price) / 1e7 : undefined },
      ...{ opened: from?.at ?? one.at, closed: end.at, hash: from?.hash ?? end.hash },
    })
  }
  return did
}

/** Everything that came of what somebody did, as Stellar has it now. */
export async function resultsFor(network: NetworkId, address: string, guard: string): Promise<Results> {
  const pocket = pocketOn(network, { owner: address, guard })
  const [, { open }] = await Promise.all([
    learn(network, address),
    readTrades(NETWORKS[network], { guard, ...(pocket && { pocket }) }),
  ])
  const kept = people.did<Kept>(network, address)
  const now = Math.floor(Date.now() / 1_000)
  return resultsOf(didOf(kept, endedOf(network, guard, ENDED), open, now), isMoney)
}
