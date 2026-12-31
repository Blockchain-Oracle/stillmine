/**
 * Our server draws Home, because it's quickest. But people hand over goods when their balance goes up. So when its
 * answer says there's more than before, this device asks Stellar too, and nobody sees the good news until it's true.
 */
import { accountOf } from '../address.ts'
import { TIME } from '../config/index.ts'
import { goesIn } from '../flow/action.ts'
import { toUnits } from '../money.ts'
import { cameIn, paymentId } from './arrivals.ts'
import type { Came } from './came.ts'
import type { Story } from './helpers.ts'
import type { History, Home } from './home.ts'
import type { Account } from './index.ts'
import type { Row } from './rows.ts'

/** What Stellar itself answers. */
export interface Source {
  account: () => Promise<Account>
  /** What came in since then. `since`: older than this it couldn't look. */
  came: (since: number) => Promise<{ all: Came[]; whole: boolean; since: number }>
  /** Its public record: slower, and goes back much further. */
  record: () => Promise<History>
  /** Whose money it was that waited at the address behind a link. */
  behind: (address: string) => Promise<Story | undefined>
}

const DAY = 86_400_000
/** One that couldn't be checked is looked up again for this long. */
const LATELY = 600_000
/** Its public record runs a second or two behind the block. */
const LOOKS = 8
const AGAIN = 2

export async function sure(
  before: Home | undefined,
  now: Home,
  stellar: Source,
  wait = pause,
): Promise<Home> {
  const [money, history] = await Promise.all([
    amounts(before, now, stellar, wait),
    rows(before, now, stellar, wait),
  ])
  return { ...now, sure: before?.sure, ...money, ...(history && { history }) }
}
/** The same for the money alone, which is there before the history is. */
export const sureMoney = async (
  before: Home | undefined,
  now: Home,
  stellar: Pick<Source, 'account'>,
  wait = pause,
): Promise<Home> => ({ ...now, sure: before?.sure, ...(await amounts(before, now, stellar, wait)) })
const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

/** Whether there's more of anything than there was. */
export const rose = (was: Account | undefined, now: Account) =>
  now.coins.some((c) => toUnits(c.amount) > toUnits(was?.coins.find((x) => x.id === c.id)?.amount ?? '0'))

/**
 * The last block there can be by now. One number from far ahead would make every later answer look old, and so would
 * many small steps. So it's counted from what Stellar said itself, and Stellar is asked again now and then.
 */
const furthest = ({ block, at }: { block: number; at: number }) =>
  block + Math.ceil(Math.max(0, Date.now() - at) / QUICKEST) + SLACK
const QUICKEST = 4_000
const SLACK = 60
const HOUR = 3_600_000

/** Good news: more money, or an old key that's off now. Only Stellar's word counts for either. */
const better = (was: Account | undefined, now: Account) =>
  rose(was, now) || (!now.oldKey && now.opened && was?.oldKey !== false)

/**
 * Nothing to change when it's true. When Stellar can't be reached at all, more money shows, but an old key that was on
 * isn't called off. Either way the next answer asks Stellar again.
 */
async function amounts(
  before: Home | undefined,
  now: Home,
  stellar: Pick<Source, 'account'>,
  wait: typeof pause,
) {
  // On the first look there's nothing to hold its block number against, so Stellar's own is asked for.
  const far = !before?.sure || now.block > furthest(before.sure)
  const early = far || Math.abs(Date.now() - (before?.sure?.at ?? 0)) > HOUR
  if (!better(before, now) && !early) return undefined
  let seen: Account | undefined
  for (let i = 0; i < LOOKS; i++) {
    if (i) await wait(TIME.record)
    seen = (await stellar.account().catch(() => undefined)) ?? seen
    if (!seen && i > 1)
      return {
        sure: undefined,
        ...(far && { block: before?.block ?? 0 }),
        ...(before?.oldKey && { oldKey: true }),
      }
    if (seen && before && far) return told(seen)
    if (seen && !better(seen, now))
      return { block: Math.min(now.block, seen.block + SLACK), sure: { block: seen.block, at: Date.now() } }
    if (seen && (seen.block >= now.block || now.block > seen.block + SLACK)) break
  }
  return seen && told(seen)
}
const told = (a: Account): Account => ({ ...a, sure: { block: a.block, at: Date.now() } })

/** One transaction can pay the same address several times. What Stellar shows is compared with all of it, by coin. */
interface Paid {
  key: string
  hash: string
  coin: string
  at: number
  units: bigint
  rows: Row[]
}
/** What a swap brought, the pool or a round, is money too, though nobody sent it. */
const brought = (r: Row) =>
  r.kind === 'swapped' || r.kind === 'paid-out' || (r.kind === 'earn' && !!r.does && !goesIn(r.does))
const isMoney = (r: Row) => (cameIn(r) || brought(r)) && !!r.coin && !!r.amount && toUnits(r.amount) > 0n
function together(rows: Row[]): Map<string, Paid> {
  const by = new Map<string, Paid>()
  for (const r of rows.filter(isMoney)) {
    const key = paymentId(r)
    const had = by.get(key) ?? { key, hash: r.hash, coin: r.coin?.id ?? '', at: r.at, units: 0n, rows: [] }
    by.set(key, { ...had, units: had.units + toUnits(r.amount ?? '0'), rows: [...had.rows, r] })
  }
  return by
}

/**
 * Without the payments Stellar never heard of. One that can't be checked stays in the list, marked, because a list with
 * holes would be wrong too. It's looked up again for a while, and it only becomes news once Stellar shows it.
 */
async function rows(before: Home | undefined, now: Home, stellar: Source, wait: typeof pause) {
  const { history } = now
  const had = before?.history?.rows
  if (!history) return undefined
  const clock = Date.now()
  const was = together(had ?? [])
  const all = together(history.rows)
  const settled = (p: Paid) => {
    const b = was.get(p.key)
    return !!b && b.units >= p.units && !(b.rows.some((r) => r.unsure) && clock - p.at < LATELY)
  }
  let open = [...all.values()].filter((p) => !settled(p) && (had || p.at > clock - DAY))
  const real = new Map<string, Came[]>()
  const unsure = new Set<string>()
  const made = new Set<string>()
  for (let i = 0; i < AGAIN && open.length; i++) {
    if (i) await wait(TIME.record)
    const came = await stellar.came(Math.min(...open.map((p) => p.at))).catch(() => undefined)
    open = open.filter((p) => {
      const its = came?.all.filter((c) => c.hash === p.hash && c.coin === p.coin) ?? []
      const shown = its.length > 0 && its.reduce((sum, c) => sum + c.units, 0n) >= p.units
      const searched = !!came?.whole && p.at >= came.since
      made.delete(p.key)
      unsure.delete(p.key)
      if (shown) real.set(p.key, its)
      else if (searched) made.add(p.key)
      else unsure.add(p.key)
      return !shown && (searched || !came)
    })
  }
  // What's older than Stellar's log is in its public record.
  const older = new Map<string, Paid>()
  const record = unsure.size ? await stellar.record().catch(() => undefined) : undefined
  if (record) {
    const there = together(record.rows)
    const reach = record.more ? (record.rows.at(-1)?.at ?? Number.POSITIVE_INFINITY) : 0
    for (const key of [...unsure]) {
      const [mine, its] = [all.get(key), there.get(key)]
      const shown = !!mine && !!its && its.units >= mine.units
      if (!shown && !(mine && mine.at > reach && clock - mine.at > LATELY)) continue
      unsure.delete(key)
      if (shown && its) older.set(key, its)
      else made.add(key)
    }
  }
  const rest = history.rows.filter((r) => !isMoney(r) || !made.has(paymentId(r)))
  const mine = (r: Row) => {
    const its = was.get(paymentId(r))?.rows
    return its?.find((x) => x.id === r.id) ?? its?.[0]
  }
  const named = await behind(
    rest.filter((r) => isMoney(r) && !mine(r)?.link && (had || r.at > clock - DAY)),
    now.address,
    stellar,
  )
  const checked = (r: Row): Row => {
    if (!isMoney(r)) return r
    const key = paymentId(r)
    const its = real.get(key)
    const by = (who?: string) => (brought(r) ? {} : { who })
    if (its) return { ...r, ...by(whoPaid(r, its)), landed: its[0]?.landed }
    const then = older.get(key)
    if (then) return { ...r, ...by(then.rows[0]?.who), landed: then.at }
    if (unsure.has(key)) return { ...r, unsure: true }
    const b = mine(r)
    if (b?.landed !== undefined) return { ...r, ...by(b.who), landed: b.landed }
    return b?.unsure ? { ...r, unsure: true } : r
  }
  const kept = rest.map((r): Row => {
    const row = checked(r)
    if (!isMoney(r) || !r.link) return row
    const b = mine(r)
    if (b?.link) return { ...row, who: b.who, link: b.link }
    if (!named.has(r.id)) return row
    const { link, ...plain } = row
    return { ...plain, ...(named.get(r.id) ?? (row.who === r.who && { who: r.link.address })) }
  })
  return { ...history, rows: kept }
}

/** Anyone can write our words with a payment, so only so many are looked up at once. */
const MOST_LINKS = 20
/**
 * Taken from a link, money comes from the link's own address, and that's all the block says. Whose it was is public too,
 * one look further, and our server's word for it isn't enough. Without that look it's shown as from that address, and
 * the next answer looks again.
 */
async function behind(rows: Row[], me: string, stellar: Pick<Source, 'behind'>) {
  const all = rows
    .flatMap(({ id, hash, link }) => (link ? [{ id, hash, address: link.address }] : []))
    .slice(0, MOST_LINKS)
    .map(async ({ id, hash, address }) => {
      const s = await stellar.behind(address).catch(() => undefined)
      const from = s?.link && s.to === me && s.hash === hash
      return [
        id,
        from ? { who: s.by, link: { until: s.link as number, address, state: 'taken' as const } } : undefined,
      ] as const
    })
  return new Map(await Promise.all(all))
}
/** Our server names who it's from. That name only stands if Stellar has it too. */
const whoPaid = (r: Row, its: Came[]) =>
  r.who && its.some((c) => c.from === accountOf(r.who ?? ''))
    ? r.who
    : (its.find((c) => c.units === toUnits(r.amount ?? '0')) ?? its[0])?.from
