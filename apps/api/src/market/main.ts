/**
 * The collector: a program of its own beside the one that carries payments. It reads what people pay on Mainnet, keeps
 * it, and makes the one list every minute. If it dies, the last list stays with its time, and it's started again.
 */
import { type ChildProcess, fork } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { rpc, scValToNative } from '@stellar/stellar-sdk'
import { connect } from '@stillmine/core/chain'
import { NETWORKS, type NetworkId, USDC } from '@stillmine/core/config'
import { readPool } from '@stillmine/core/earn/read'
import type { Rules } from '@stillmine/core/market/facts'
import { log } from '../log.ts'
import { runRounds } from '../rounds/run.ts'
import { Acts } from '../runner/account.ts'
import { runnerKeys } from '../runner/keys.ts'
import { ourMarket } from '../runner/ours.ts'
import { FILE } from '../settings.ts'
import { runTrades } from '../trades/run.ts'
import { polite, Refused } from './ask.ts'
import { bookCandles, bookNow } from './book.ts'
import { copy } from './copies.ts'
import type { Told } from './holders.ts'
import { type Live, makeList } from './list.ts'
import { ownersOf, programOf } from './owners.ts'
import {
  type Candle,
  rulesOf,
  type Step,
  type Store,
  type Swap,
  safeToRead,
  startOf,
  writer,
} from './store.ts'
import { type Known, onStellar, THINGS } from './things.ts'
import {
  ALSO,
  BY_CONTRACT,
  type Counted,
  HERE,
  type Hop,
  hopOf,
  joined,
  prices,
  swapsOf,
  type Trade,
} from './trades.ts'
import { waysOf } from './ways.ts'

const [SECOND, MINUTE, HOUR] = [1_000, 60_000, 3_600_000]
const [HOURS, DAYS] = [3_600, 86_400]
const { horizon, rpc: nodes } = NETWORKS.mainnet
/** Dollars from which a swap is written down, in cents. */
const LEAST = 1_000
/** Behind by more than this, in seconds, the trades in between are taken from Stellar's own counting. */
const BEHIND = 3 * HOURS
const ROUTER = 'CBQDHNBFBZYE4MKPWBSJOPIYLW4SFSXAXUTSXJN76GNKYVYPCKWC6QUK'
/** Reflector's three: the big coins, the world's money, and Stellar's own coins. */
const REFLECTOR = {
  coins: 'CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN',
  money: 'CBKGPWGKSKZF52CFHMTRR23TBWTPMRDIYZ4O2P5VS65BMHYH4DXMCJZC',
  here: 'CALI2BYU2JE6WVRUFYTS6MSBNEHGJ35P4AVCZYF3B6QOE3QKOB2PLE6M',
} as const
/** The ones worth keeping for good: what a round is decided by, and the money of the coins on the list. */
const KEPT = new Set(
  [
    'BTC',
    'ETH',
    'SOL',
    'XRP',
    'DOGE',
    'XLM',
    'XAU',
    'EUR',
    'GBP',
    'ZAR',
    'ARS',
    'PEN',
    'NGN',
    'MXN',
    'BRL',
    'JPY',
  ].concat(HERE.map((t) => t.on as string)),
)
const BONDS = 'https://api.etherfuse.com/lookup/tokens/cost'

if (!safeToRead(process.versions.sqlite ?? '0')) {
  log('market-off', { why: `SQLite ${process.versions.sqlite} can break a file that several programs read` })
  process.exit(3)
}

const files: Store = writer()
/** Stellar's history server: about a hundred in five minutes for our address, and payments need some of them. */
const stellar = polite(75)
const book = polite(180)
const others = polite(60)
const node = new rpc.Server((nodes[1] ?? nodes[0]) as string)

const live = { book: new Map(), second: new Map(), warned: new Set() } as {
  book: Map<string, { usd: number; volume: number }>
  second: Map<string, number>
  warned: Set<string>
} satisfies Live
/** What others said last stays through a restart: some of them only speak every five minutes, or once a day. */
const OTHERS = 'others'
/** When our Testnet market was last looked after, for whoever asks how the server is. */
const OURS = 'ours'
/** The same for our part in the rounds. */
const ROUNDS_DONE = 'rounds'
const TRADES_DONE = 'trades'
const said = files.list(OTHERS)
if (said && Date.now() - said.at < 24 * HOUR) live.second = new Map(JSON.parse(said.body))
const seconds = () => Math.floor(Date.now() / 1_000)
const xlm = () => live.book.get('native')?.usd ?? files.before('native', 60, seconds() + 1, 1)[0]?.close
/** What a coin of Stellar's costs right now, by its full name. */
const usd = (coin: string) => {
  if (coin === USDC.mainnet) return 1
  const t = THINGS.find((x) => x.on === coin)
  return (
    t &&
    (live.book.get(t.id)?.usd ?? files.before(t.id, 60, seconds() + 1, 1)[0]?.close ?? live.second.get(t.id))
  )
}

const steady = prices()
function take(hops: Hop[], source: string, upTo: string) {
  const one = xlm()
  files.paid(one ? steady(hops, one) : [])
  files.swaps(swapsOf(hops, usd, LEAST) as Swap[], source, upTo)
}

// ---- Every trade on Stellar's own exchange -------------------------------------------------------------------------
const PAGE = 200
const list = <T>(path: string) =>
  stellar.json<{ _embedded: { records: T[] } }>(`${horizon}/${path}`).then((r) => r._embedded.records)
let read = files.place('trades')
let seen = 0
/** Reads on until it's at the newest. A swap that goes through several coins can end on the next page, so its last one waits. */
async function trades() {
  if (!read) {
    const [newest] = await list<Trade>('trades?order=desc&limit=1')
    read = newest?.paging_token
    if (read) files.reached('trades', read)
    return
  }
  for (;;) {
    const page = await list<Trade>(`trades?order=asc&limit=${PAGE}&cursor=${read}`)
    const [end] = page.slice(-1)
    if (!end) return
    seen = Date.parse(end.ledger_close_time) / 1_000
    if (seconds() - seen > BEHIND) {
      // Too far to read trade by trade. The candles come from Stellar's own counting.
      read = undefined
      for (const t of HERE) old.add(t)
      return
    }
    const last = end.paging_token.split('-')[0]
    const whole = page.length < PAGE ? page : page.filter((t) => t.paging_token.split('-')[0] !== last)
    const done = (whole.length ? whole : page) as Trade[]
    read = done.at(-1)?.paging_token as string
    take(
      done.flatMap((t) => hopOf(t) ?? []),
      'trades',
      read,
    )
    if (page.length < PAGE) return
  }
}

// ---- Every swap at Aquarius, by its events ---------------------------------------------------------------------------
/** The newest block a node knows is asked for once; from then on it says itself how far it read. */
const from = async (source: string, back: number) => {
  const cursor = files.place(source)
  return cursor ? { cursor } : { startLedger: (await node.getLatestLedger()).sequence - back }
}
async function events(
  source: string,
  back: number,
  contracts: string[],
  use: (e: rpc.Api.EventResponse[], cursor: string) => void,
) {
  for (;;) {
    const at = await from(source, back)
    const filters: rpc.Api.EventFilter[] = [{ type: 'contract', contractIds: contracts }]
    const r = await node
      .getEvents({ ...(at as { startLedger: number }), filters, limit: PAGE })
      .catch((e: unknown) => {
        // A place it no longer remembers. It starts again from what it does.
        if ('cursor' in at && /start|range|cursor/i.test(String((e as Error)?.message ?? JSON.stringify(e))))
          files.reached(source, '')
        throw e
      })
    use(r.events, r.cursor)
    if (r.events.length < PAGE) return
  }
}
const swaps = () =>
  events('aquarius', 17_000, [ROUTER], (all, cursor) => {
    const hops = all.flatMap((e): Hop[] => {
      const [what, , who] = e.topic.map(scValToNative)
      if (what !== 'swap') return []
      const [, sold, bought, gave, got] = scValToNative(e.value) as [string, string, string, bigint, bigint]
      return [
        {
          ...{
            op: BigInt(e.id.split('-')[0] as string),
            at: Date.parse(e.ledgerClosedAt) / 1_000,
            who: String(who),
          },
          ...{ sold: BY_CONTRACT.get(sold) ?? sold, bought: BY_CONTRACT.get(bought) ?? bought },
          ...{ gave: BigInt(gave), got: BigInt(got), hash: e.txHash },
        },
      ]
    })
    take(
      hops.filter((h) => h.gave > 0n && h.got > 0n),
      'aquarius',
      cursor,
    )
  })

// ---- Reflector: a second opinion, and what rounds will be decided by ----------------------------------------------------
const oracle = () =>
  events('reflector', 200, Object.values(REFLECTOR), (all, cursor) => {
    const heard = all.flatMap((e) => {
      const [, what, time] = e.topic.map(scValToNative)
      const { update_data } = (what === 'update' ? scValToNative(e.value) : {}) as {
        update_data?: [string, bigint][]
      }
      return (update_data ?? []).flatMap(([name, price]) => {
        const asset = BY_CONTRACT.get(String(name)) ?? String(name)
        const at = Number(BigInt(time) / 1_000n)
        const value = Number(price) / 1e14
        for (const t of THINGS)
          if ((t.worth && t.worth === asset) || (t.on === asset && !t.book)) live.second.set(t.id, value)
        return KEPT.has(asset) ? [{ asset, at, price: BigInt(price) }] : []
      })
    })
    files.oracle(heard, 'reflector', cursor)
  })

// ---- What lending and bonds bring ----------------------------------------------------------------------------------------
const ways = waysOf(files, others)
async function rates() {
  const day = Math.floor(seconds() / DAYS)
  const [pool, there, bonds] = await Promise.allSettled([
    readPool(NETWORKS.mainnet),
    readPool(NETWORKS.testnet),
    others.json<
      Record<string, { token_symbol: string; current_basis_points: number; token_cost_in_usd: string }>
    >(BONDS),
  ])
  if (pool.status === 'fulfilled')
    for (const c of pool.value.coins) {
      const t = THINGS.find((x) => x.on === c.id)
      if (t) files.rate(`lent:${t.id}`, day, c.lends)
    }
  if (bonds.status === 'fulfilled')
    for (const b of Object.values(bonds.value)) {
      const t = THINGS.find((x) => x.by === 'etherfuse.com' && x.code === b.token_symbol)
      if (!t) continue
      files.rate(`held:${t.id}`, day, b.current_basis_points / 10_000)
      live.second.set(t.id, Number(b.token_cost_in_usd))
    }
  ways.pools(
    pool.status === 'fulfilled' ? pool.value : undefined,
    there.status === 'fulfilled' ? there.value : undefined,
    (coin) => usd(coin) ?? 0,
  )
  for (const r of [pool, there, bonds]) if (r.status === 'rejected') throw r.reason
}
/** Everybody else's. One that doesn't answer keeps its last word, and doesn't hold up the others. */
async function brings() {
  const all = await Promise.allSettled([
    ways.before(),
    ways.gami('gami', () => 1),
    ways.gami('gami-xlm', () => xlm() ?? 0),
    ways.zenex(),
    ways.noether(),
    ...(['bills', 'brazil', 'mexico'] as const).map(ways.bond),
  ])
  for (const r of all) if (r.status === 'rejected') log('way-late', { why: String(r.reason).slice(0, 200) })
}

// ---- Old candles, slowly ---------------------------------------------------------------------------------------------------
/** Those whose past still has to be fetched. The front of the list first. */
const old = new Set<Known>(HERE.filter((t) => !files.place(`long:${t.id}`)))
/** Those whose last minutes nobody counted while we were away. One question for each length. */
const lately = new Set<Known>(HERE)
const side = (name: string, id: string) => {
  const [code = '', issuer] = id.split(':')
  return id === 'native'
    ? `${name}_asset_type=native`
    : `${name}_asset_type=credit_alphanum${code.length > 4 ? 12 : 4}&${name}_asset_code=${code}&${name}_asset_issuer=${issuer}`
}
/** Two markets as one, in dollars. */
async function together(step: Step, counted: (against: string) => Promise<Counted[]>) {
  const [dollars, xlms] = [await counted(USDC.mainnet), await counted('native')]
  const each = new Map(files.before('native', step, seconds() + 1, 800).map((c) => [c.at, c.close]))
  // An older minute of XLM than we have: its hour says it well enough.
  const hour = new Map(files.before('native', 60, seconds() + 1, 800).map((c) => [c.at, c.close]))
  return joined(dollars, xlms, (at) => each.get(at) ?? hour.get(startOf(60, at)) ?? xlm())
}
const of = (t: Known, against: string) =>
  `trade_aggregations?${side('base', t.on as string)}&${side('counter', against)}`
/** The last two hundred minutes and fives in which somebody traded it, however long ago that is. */
async function minutes(t: Known) {
  for (const step of [1, 5] as const) {
    const query = `resolution=${step * 60_000}&order=desc&limit=${PAGE}`
    files.candles(t.id, step, await together(step, (against) => list<Counted>(`${of(t, against)}&${query}`)))
  }
}
/** One coin's past, against dollars and against XLM: quarters of two days, hours of a month, days of a year. */
async function past(t: Known) {
  const now = seconds()
  for (const [step, back] of [
    [15, 2 * DAYS],
    [60, 34 * DAYS],
    [1440, 365 * DAYS],
  ] as [Step, number][]) {
    const long = step * 60
    const counted = async (against: string) => {
      const all: Counted[] = []
      for (let to = startOf(step, now) + long; to > now - back; to -= PAGE * long) {
        const start = Math.max(to - PAGE * long, startOf(step, now - back))
        const query = `resolution=${long * 1_000}&start_time=${start * 1_000}&end_time=${to * 1_000}&order=desc&limit=${PAGE}`
        all.push(...(await list<Counted>(`${of(t, against)}&${query}`)))
      }
      return all
    }
    keepLonger(t, step, await together(step, counted))
  }
  files.reached(`long:${t.id}`, String(now))
}
/** Hours make four hours, and days make weeks. */
function keepLonger(t: Known, step: Step, candles: Candle[]) {
  files.candles(t.id, step, candles)
  if (step === 60) files.candles(t.id, 240, longer(candles, 240))
  if (step === 1440) files.candles(t.id, 10080, longer(candles, 10080))
}
function longer(short: readonly Candle[], step: Step): Candle[] {
  const each = new Map<number, Candle>()
  for (const d of short) {
    const at = startOf(step, d.at)
    const w = each.get(at)
    each.set(
      at,
      w
        ? {
            ...{
              at,
              open: w.open,
              close: d.close,
              high: Math.max(w.high, d.high),
              low: Math.min(w.low, d.low),
            },
            ...{ volume: w.volume + d.volume, trades: w.trades + d.trades },
          }
        : { ...d, at },
    )
  }
  return [...each.values()]
}
/** Fifteen days of what changed hands on Stellar, for what has its price from elsewhere. */
const also = new Set<Known>(ALSO.filter((t) => t.on !== 'native' && !files.place(`here:${t.id}`)))
async function days(t: Known) {
  for (const [step, many] of [
    [1440, 16],
    [60, 26],
  ] as [Step, number][]) {
    const query = `resolution=${step * MINUTE}&order=desc&limit=${many}`
    const all = await together(step, async (against) =>
      against === t.on ? [] : list<Counted>(`${of(t, against)}&${query}`),
    )
    files.candles(onStellar(t.on as string), step, all)
  }
  files.reached(`here:${t.id}`, String(seconds()))
}
async function fill() {
  const from = also.size ? also : lately.size ? lately : old
  const [t] = from
  if (!t) return
  from.delete(t)
  await (from === also ? days(t) : from === lately ? minutes(t) : past(t)).catch((e) => {
    // At the end of the row, so one that can't be read doesn't hold up the others.
    from.add(t)
    throw e
  })
}

// ---- The book: now, once a minute, and its candles once an hour ----------------------------------------------------------------
const BOOKED = THINGS.filter((t) => t.book)
/** The one whose candles are the oldest. A new one needs a year of days, and the others only what's new. */
async function candles() {
  const at = (t: Known) => Number(files.place(`books:${t.id}`) ?? 0)
  const t = BOOKED.reduce((a, b) => (at(b) < at(a) ? b : a))
  const now = seconds()
  if (now - at(t) < HOURS) return
  const since = Math.min(now - at(t), 400 * DAYS)
  const [quarters, hours, days] = await Promise.all([
    bookCandles(book, t, 15, now - Math.min(since + HOURS, 2 * DAYS)),
    bookCandles(book, t, 60, now - Math.min(since + 6 * HOURS, 34 * DAYS)),
    bookCandles(book, t, 1440, now - since - 2 * DAYS),
  ])
  files.candles(t.id, 15, quarters)
  files.candles(t.id, 60, hours)
  // Only whole ones: the first of what was asked may have begun before it.
  files.candles(t.id, 240, longer(hours, 240).slice(1))
  files.candles(t.id, 1440, days)
  if (since > 8 * DAYS) files.candles(t.id, 10080, longer(days, 10080))
  files.reached(`books:${t.id}`, String(now))
}
async function now() {
  const all = await bookNow(book)
  for (const [id, said] of all) live.book.set(id, said)
  // So the newest candle moves every minute. Once an hour the book's own take their place, with their volumes.
  files.paid([...all].map(([asset, { usd }]) => ({ asset, at: seconds(), usd, volume: 0 })))
}

// ---- How many there are, once a day --------------------------------------------------------------------------------------------------
interface Issued {
  asset_issuer: string
  accounts: { authorized: number }
  flags: { auth_revocable: boolean; auth_clawback_enabled: boolean }
  _links: { toml: { href: string } }
  balances: Record<string, string>
  claimable_balances_amount: string
  liquidity_pools_amount: string
  contracts_amount: string
}
/** Stellar's own word for how many Lumens are in use. Its foundation and what nobody can ever move aren't in it. */
const LUMENS = 'https://dashboard.stellar.org/api/v3/lumens'
async function supply() {
  const day = Math.floor(seconds() / DAYS)
  const t = THINGS.find((x) => x.on && Number(files.place(`supply:${x.id}`) ?? 0) < day)
  if (!t?.on) return
  const used = t.on === 'native'
  let units: number
  if (used) units = Number((await others.json<{ circulatingSupply: string }>(LUMENS)).circulatingSupply)
  else {
    const [code, issuer] = t.on.split(':')
    const [a] = await list<Issued>(`assets?asset_code=${code}&asset_issuer=${issuer}`)
    if (a) await rules(t.on, a, code as string)
    units = !a
      ? 0
      : [
          ...Object.values(a.balances),
          a.claimable_balances_amount,
          a.liquidity_pools_amount,
          a.contracts_amount,
        ].reduce((sum, n) => sum + Number(n), 0)
  }
  if (units > 0) files.keepSupply(t.on, units, used, seconds())
  files.reached(`supply:${t.id}`, String(day))
}

/** Everybody can give a coin a famous name, so the page says who else did. */
const ALIKE = 200
const siteOf = (a: Issued) => /^https?:\/\/([^/]+)/.exec(a._links.toml.href)?.[1]
async function rules(id: string, a: Issued, code: string) {
  const [alike, maker] = await Promise.all([
    list<Issued>(`assets?asset_code=${code}&limit=${ALIKE}`),
    stellar.json<{ thresholds: { med_threshold: number }; signers: { weight: number }[] }>(
      `${NETWORKS.mainnet.horizon}/accounts/${a.asset_issuer}`,
    ),
  ])
  const others = alike.filter((x) => x.asset_issuer !== a.asset_issuer)
  const weight = maker.signers.reduce((sum, s) => sum + s.weight, 0)
  const said: Rules = {
    ...{ freezes: a.flags.auth_revocable, takes: a.flags.auth_clawback_enabled },
    more: weight > 0 && weight >= maker.thresholds.med_threshold,
    same: others.length,
    ...(alike.length >= ALIKE && { over: true as const }),
    also: others
      .sort((x, y) => y.accounts.authorized - x.accounts.authorized)
      .slice(0, 2)
      .map((x) => {
        const by = siteOf(x)
        return { issuer: x.asset_issuer, many: x.accounts.authorized, ...(by && { by }) }
      }),
  }
  files.make(rulesOf(id), JSON.stringify(said), Date.now())
}

// ---- Who holds it: counted once a week, and those with the most looked at again every day -----------------------------------------
const COUNTER = import.meta.url.endsWith('.ts') ? 'holders.ts' : 'holders.js'
const WEEKLY = 7 * DAYS
/** When few people pay, in hours of London. It downloads for some minutes. */
const NIGHT = [1, 5] as const
let counter: ChildProcess | undefined
function count() {
  const last = Number(files.place('counted') ?? 0)
  const hour = new Date().getUTCHours()
  if (counter || seconds() - last < WEEKLY || (last && (hour < NIGHT[0] || hour >= NIGHT[1]))) return
  const started = Date.now()
  let many = 0
  counter = fork(fileURLToPath(new URL(`./${COUNTER}`, import.meta.url)), {
    // It lets the others go first, and it sends numbers no plain number can hold.
    ...{ execArgv: ['--max-old-space-size=192'], serialization: 'advanced' as const },
  })
  counter.on('message', ({ id, held }: Told) => {
    many++
    files.keepHeld(id, held.many, held.units, seconds())
    const part = (units: bigint) => Number(units) / Number(held.units || 1n)
    files.keepRanks(id, [
      ...(held.pools ? [{ who: 'pool', kind: 'pool' as const, part: part(held.pools) }] : []),
      ...held.top.map((h) => ({ who: h.who, kind: 'account' as const, part: part(h.units) })),
    ])
    const t = THINGS.find((x) => x.on === id)
    if (t) files.reached(`owned:${t.id}`, '0')
  })
  counter.once('exit', (code) => {
    counter = undefined
    if (many) files.reached('counted', String(seconds()))
    log('counted', { coins: many, code, minutes: Math.round((Date.now() - started) / 6_000) / 10 })
  })
}
async function owners() {
  const day = Math.floor(seconds() / DAYS)
  const t = THINGS.find((x) => x.on && files.held(x.on) && Number(files.place(`owned:${x.id}`) ?? 0) < day)
  if (!t?.on) return
  const [all, was] = [files.held(t.on), files.ranks(t.on)]
  const pool = was.filter((r) => r.kind === 'pool' && r.who === 'pool')
  const now = await ownersOf(
    node,
    t.on,
    was.filter((r) => !pool.includes(r)).map((r) => r.who),
  )
  const list = now.map(({ who, kind, units, runs }) => {
    const [is, name] = programOf(runs) ?? [kind]
    return { who, kind: is, name, part: Number(units) / Number(all?.units || 1n) }
  })
  if (list.length)
    files.keepRanks(
      t.on,
      [...pool, ...list].sort((a, b) => b.part - a.part),
    )
  files.reached(`owned:${t.id}`, String(day))
}

// ---- Makers the public list warns of, as the front keeps it -----------------------------------------------------------------------
function warned() {
  const front = new DatabaseSync(FILE, { readOnly: true, timeout: 2_000 })
  try {
    const all = front
      .prepare("select address from who where tags like '%malicious%' or tags like '%unsafe%'")
      .all()
    live.warned = new Set(all.map((r) => String(r.address)))
  } finally {
    front.close()
  }
}

// ---- The clock --------------------------------------------------------------------------------------------------------------------------
function make() {
  const started = performance.now()
  const body = JSON.stringify(makeList(files, live, seconds()))
  files.make('all', body, Date.now())
  files.make(OTHERS, JSON.stringify([...live.second]), Date.now())
  const { things } = JSON.parse(body) as { things: unknown[] }
  log('list', {
    things: things.length,
    bytes: body.length,
    ms: Math.round(performance.now() - started),
    asked: stellar.used,
    behind: seen ? seconds() - seen : undefined,
  })
}
/** One kind of work, again and again, never twice at once. One that fails says so and is tried again. */
function every(ms: number, name: string, work: () => Promise<void> | void) {
  const go = async () => {
    try {
      await work()
    } catch (e) {
      log('market-late', {
        what: name,
        why: String((e as Error)?.message ?? e).slice(0, 200),
        refused: e instanceof Refused || undefined,
      })
    }
    setTimeout(go, ms)
  }
  return go()
}

process.on('disconnect', () => {
  counter?.kill()
  process.exit(0)
})
for (const signal of ['SIGTERM', 'SIGINT'] as const)
  process.once(signal, () => {
    counter?.kill()
    files.close()
    process.exit(0)
  })

// Prices first: without them a trade for XLM says nothing in dollars.
await every(MINUTE, 'book', now)
void every(20 * SECOND, 'trades', trades)
void every(10 * SECOND, 'aquarius', swaps)
void every(MINUTE, 'reflector', oracle)
void every(5 * MINUTE, 'rates', rates)
setTimeout(() => void every(30 * MINUTE, 'ways', brings), 20 * SECOND)
void every(2 * SECOND, 'candles', candles)
void every(5 * SECOND, 'past', fill)
void every(30 * SECOND, 'supply', supply)
void every(20 * SECOND, 'owners', owners)
setTimeout(() => void every(HOUR, 'count', count), 5 * MINUTE)
void every(HOUR, 'warned', warned)
void every(HOUR, 'copies', copy)
void every(6 * HOUR, 'tidy', () => files.tidy(seconds()))
setTimeout(() => void every(MINUTE, 'list', make), 8 * SECOND)

// Our own market on Testnet, and our part in the rounds. Only one server has this key, so no two of them trade against
// each other.
const secret = process.env.RUNNER_SECRET
const keys = secret ? runnerKeys(secret) : undefined
const market = keys && new Acts(connect(NETWORKS.testnet), keys.market)
/** One of each network, for rounds and trades together: an account sends one thing after the other. */
const houses = new Map<NetworkId, Acts>()
const house = (network: NetworkId) => {
  if (!keys) return undefined
  const it = houses.get(network) ?? new Acts(connect(NETWORKS[network]), keys.rounds)
  houses.set(network, it)
  return it
}
if (market && keys) {
  const look = ourMarket(market, keys, usd)
  void every(MINUTE, 'ours', async () => {
    const went = await look()
    if (went) files.make(OURS, String(went), Date.now())
  })
}
const rounds = runRounds({
  ...{ keys, market, house },
  past: async (coin, since) => {
    const t = THINGS.find((x) => x.book === coin)
    return t ? (await bookCandles(book, t, 1, since)).map((c) => ({ at: c.at, usd: c.open })) : []
  },
})
if (keys) void every(MINUTE, 'rounds', () => files.make(ROUNDS_DONE, '', rounds.at))
const looked = runTrades({ files, house })
void every(MINUTE, 'looked', () => files.make(TRADES_DONE, '', looked.at))
