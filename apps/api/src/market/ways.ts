/**
 * What each place brings that money can lie at, from whoever counts it: the pool and the vaults themselves, the maker of
 * a vault, whoever pays rewards on it, and the exchange. Each answer is looked at before it's believed, and one that
 * can't be had leaves the last one standing with its own time.
 */
import { connect } from '@stillmine/core/chain'
import { LEND, MARKET, NETWORKS, type Network, USDC } from '@stillmine/core/config'
import type { Pool } from '@stillmine/core/earn/read'
import { readVaults } from '@stillmine/core/earn/vaults'
import { type Lies, WAYS, type WayId, type WayNow, type WaysNow } from '@stillmine/core/earn/ways'
import { readRecords, record } from '@stillmine/core/read/records'
import { findRoute } from '@stillmine/core/swap'
import type { polite } from './ask.ts'
import type { Store } from './store.ts'

const DAY = 86_400
const YEAR = 365
const today = () => Math.floor(Date.now() / 1_000 / DAY)
const dayOf = (said: string) =>
  Math.floor(Date.parse(`${said}${/Z|[+-]\d\d:\d\d$/.test(said) ? '' : 'Z'}`) / 1_000 / DAY)
/** The last thing said on each day. */
const daily = (all: readonly (readonly [number, number])[]) =>
  [...new Map(all.filter(([d, v]) => d > 0 && Number.isFinite(v)))].sort(([a], [b]) => a - b)
/** A number that could be one. Somebody else's mistake is not to become a promise of ours. */
const fair = (n: unknown, least: number, most: number) => {
  const v = Number(n)
  if (!Number.isFinite(v) || v < least || v > most) throw new Error(`${v} can't be`)
  return v
}

/** Seven digits say all of it, and a year of days is sent to everybody. */
const short = (_: string, v: unknown) =>
  typeof v === 'number' && !Number.isInteger(v) ? Number(v.toPrecision(7)) : v

/** Blend's pools as others counted them from the day they opened. */
const LLAMA = 'https://yields.llama.fi/chart/'
const BEFORE_US = {
  blend: '08651fa6-6277-5b46-98ae-b71998b6ce69',
  'blend-eur': 'a3a4a8d2-854d-5c0d-811b-0d72a5047848',
} as const
/** The way a pool's coin is written down as, on Mainnet and on Testnet. */
const lent = (id: string, network = 'mainnet') =>
  network === 'mainnet' ? `lent:${id}` : `lent:${network}:${id}`

const UPSHIFT = 'https://api.upshift.finance/v1/tokenized_vaults/'
const PAGE = 'https://app.upshift.finance/vaults/stellar/'
const REWARDS = 'https://api.merkl.xyz/v4/opportunities/'
const GAMI = {
  gami: { page: 'gami-earnusdc', pays: '12848640496271100237' },
  'gami-xlm': { page: 'gami-earnxlm', pays: '12409010354342516170' },
} as const
const ZENEX = 'https://api.zenex.trade/v1/stats?window='
/** What's bought and sold again to see what the way in and out costs, in dollars. */
const TRIED = [100, 5_000]
/** With fewer days than this in our record, what a share grew by isn't made into a yearly rate. */
const YOUNG = 7

interface Upshift {
  historical_apy: Record<string, number>
  historical_snapshots: { snapshot_datetime: string; asset_share_ratio: number }[]
  start_datetime: string
}
interface Rewards {
  apr: number
  nativeApr: number
  latestCampaignEnd: string | number
}
interface Zenex {
  data: {
    kpis: { trades: number; traders: number; vaultApr: Part }
    series: { t: string; vaultApr7d: Part | null }[]
  }
}
type Part = { numerator: string; denominator: string }
const part = (p: Part) => Number(p.numerator) / Number(p.denominator)

export function waysOf(files: Store, others: ReturnType<typeof polite>) {
  const main = connect(NETWORKS.mainnet)
  /** The last of each, also from before we were started. */
  const NAME = 'ways'
  const kept = (): WaysNow => {
    const said = files.list(NAME)
    return said ? (JSON.parse(said.body) as WaysNow) : { at: 0, ways: {}, testnet: {} }
  }
  const now = kept()
  const say = () => {
    now.at = Date.now()
    files.make(NAME, JSON.stringify(now, short), now.at)
  }
  const put = (id: WayId, w: Omit<WayNow, 'at'>, network: 'ways' | 'testnet' = 'ways') => {
    now[network][id] = { at: Date.now(), ...w }
  }

  const pooled = (
    id: 'blend' | 'blend-xlm' | 'blend-eur',
    pool: Pool,
    prices: (coin: string) => number,
    on: Network,
  ) => {
    const coin =
      on.id === 'mainnet'
        ? WAYS[id].coin
        : id === 'blend-xlm'
          ? 'native'
          : pool.coins.find((c) => c.id !== 'native')?.id
    const c = pool.coins.find((x) => x.id === coin)
    if (!c || !coin) return
    const usd = (units: bigint) => (Number(units) / 1e7) * prices(MARKET.same[coin] ?? coin)
    const days = files.rated(lent(coin, on.id), today() - YEAR)
    put(
      id,
      {
        ...{ own: c.lends, days, counts: 'rate', since: days[0]?.[0] ?? today() },
        ...{
          all: usd(c.all),
          where: [
            ['free', usd(c.left)],
            ['lent', usd(c.all - c.left)],
          ],
        },
      },
      on.id === 'mainnet' ? 'ways' : 'testnet',
    )
  }
  /** What lending brings, on both networks. `prices`: in dollars. */
  function pools(main: Pool | undefined, there: Pool | undefined, prices: (coin: string) => number) {
    for (const [pool, network] of [
      [main, NETWORKS.mainnet],
      [there, NETWORKS.testnet],
    ] as const) {
      if (!pool) continue
      for (const c of pool.coins) files.rate(lent(c.id, network.id), today(), c.lends)
      for (const id of ['blend', 'blend-xlm', 'blend-eur'] as const)
        if (network.id === 'mainnet' || id !== 'blend-eur') pooled(id, pool, prices, network)
    }
    say()
  }
  /** The days before we looked, once. */
  async function before() {
    for (const [id, chart] of Object.entries(BEFORE_US)) {
      const coin = WAYS[id as WayId].coin
      if (files.place(`before:${coin}`)) continue
      const { data } = await others.json<{ data: { timestamp: string; apy: number }[] }>(LLAMA + chart)
      files.brought(
        lent(coin),
        daily(data.map((x) => [dayOf(x.timestamp), x.apy / 100])).filter(([d]) => d < today()),
      )
      files.reached(`before:${coin}`, String(today()))
    }
  }

  async function gami(id: 'gami' | 'gami-xlm', prices: (coin: string) => number) {
    const { coin, at } = WAYS[id]
    const [says, pays, vaults, page] = await Promise.all([
      others.json<Upshift>(UPSHIFT + at),
      others.json<Rewards>(REWARDS + GAMI[id].pays).catch(() => undefined),
      readVaults(NETWORKS.mainnet),
      others.text(PAGE + GAMI[id].page).catch(() => ''),
    ])
    const own = fair(says.historical_apy['30'], -0.9, 0.5)
    const ends = Number(pays?.latestCampaignEnd)
    const more = pays && ends * 1_000 > Date.now() ? fair(pays.apr / 100, 0, 0.5) : undefined
    files.rate(`vault:${id}`, today(), own, more ?? 0, more ? ends : undefined)
    const days = daily(
      says.historical_snapshots.map((s) => [dayOf(s.snapshot_datetime), s.asset_share_ratio]),
    )
    // Before the first money came in, a share stood still at one.
    const first = Math.max(0, days.findIndex(([, v]) => v !== 1) - 1)
    const v = vaults.find((x) => x.id === id)
    const all = v && (Number(v.all) / 1e7) * prices(coin)
    const free = v && (Number(v.free) / 1e7) * prices(coin)
    put(id, {
      ...{ own, days: days.slice(first).slice(-YEAR), counts: 'worth', since: dayOf(says.start_datetime) },
      ...(more && { more, until: ends }),
      ...(all && free !== undefined && { all, where: spread(page, all, free) }),
    })
    say()
  }
  async function zenex() {
    const { data } = await others.json<Zenex>(`${ZENEX}all`)
    const own = fair(part(data.kpis.vaultApr), -5, 5)
    files.rate('pot:zenex', today(), own)
    const days = data.series.flatMap((s): [number, number][] =>
      s.vaultApr7d ? [[dayOf(s.t), fair(part(s.vaultApr7d), -50, 50) / 52]] : [],
    )
    const inside = await lyingAt(WAYS.pot.at)
    put('pot', {
      ...{ own, days, counts: 'weeks', since: dayOf(data.series[0]?.t ?? '') },
      ...{ traders: data.kpis.traders, trades: data.kpis.trades },
      ...(inside && { all: inside }),
    })
    say()
  }
  /** A bond in dollars, day by day, and what the exchange keeps on the way in and out. */
  async function bond(id: 'bills' | 'brazil' | 'mexico') {
    const coin = WAYS[id].holds ?? ''
    const own = files.rates().get(`held:${coin}`)?.own
    if (own === undefined) return
    const days = files
      .before(coin, 1440, Math.floor(Date.now() / 1_000) + 1, YEAR)
      .map((c): [number, number] => [Math.floor(c.at / DAY), c.close])
    const costs: [number, number][] = []
    for (const usd of TRIED) {
      const got = await path(USDC.mainnet, coin, usd)
      const back = got && (await path(coin, USDC.mainnet, got))
      if (back) costs.push([usd, Math.max(0, usd - back)])
    }
    put(id, { own, days, counts: 'worth', ...(costs.length && { costs }) })
    say()
  }
  /** The way our own swap would take, since that's how they'd buy it. */
  async function path(give: string, get: string, amount: number) {
    const units = BigInt(Math.round(amount * 1e7))
    const r = await findRoute(main, { give, get, units }, AbortSignal.timeout(20_000))
    return Number(r?.gets ?? 0) / 1e7
  }
  /** What one share of Noether's pot is worth. It keeps no past, so ours begins on the day we first looked. */
  async function noether() {
    const it = (await readVaults(NETWORKS.testnet)).find((v) => v.id === 'pot')
    if (!it) return
    files.rate('share:noether', today(), it.share)
    const days = files.rated('share:noether', today() - YEAR)
    const [first, last] = [days[0], days.at(-1)]
    const long = first && last ? last[0] - first[0] : 0
    // A day or two says nothing about a year.
    const own = first && last && long >= YOUNG ? (last[1] / first[1]) ** (YEAR / long) - 1 : undefined
    const [all, free] = [Number(it.all) / 1e7, Number(it.free) / 1e7]
    const where: [Lies, number][] = [
      ['free', Math.min(free, all)],
      ['lent', Math.max(0, all - free)],
    ]
    put(
      'pot',
      {
        ...(own !== undefined && { own }),
        days,
        counts: 'worth',
        all,
        where,
        ...(days[0] && { since: days[0][0] }),
      },
      'testnet',
    )
    say()
  }
  return { pools, before, gami, zenex, bond, noether }
}

/** Circle's dollars that lie at a contract on Mainnet. */
async function lyingAt(who: string) {
  const { records } = await readRecords(NETWORKS.mainnet, [
    record(LEND.mainnet.coins[USDC.mainnet] ?? '', ['Balance', { who }]),
  ])
  const says = records[0]?.says
  return says && typeof says === 'object' && 'amount' in says ? Number(says.amount) / 1e7 : undefined
}

/** Every pair the vault's own page draws its picture from: a name and what lies there, in dollars. */
const DRAWN = /\\?"id\\?":\\?"([a-z0-9-]+)\\?",\\?"label\\?":\\?"[^"\\]*\\?",\\?"valueUsd\\?":([\d.]+)/g
/** The part that can come out now, what waits in its own account, and where the rest works. */
export function spread(page: string, all: number, free: number): [Lies, number][] {
  const at = new Map([...page.matchAll(DRAWN)].map(([, name = '', usd]) => [name, Number(usd)]))
  const known = (['templar', 'spectra'] as const).flatMap((n): [Lies, number][] => {
    const usd = at.get(n) ?? 0
    return usd > all * 0.02 && usd < all ? [[n, usd]] : []
  })
  const waits = Math.max(0, Math.min(all, at.get('undeployed') ?? 0) - free)
  const rest = all - free - waits - known.reduce((sum, [, usd]) => sum + usd, 0)
  if (rest < 0)
    return [
      ['free', free],
      ['other', all - free],
    ]
  return ([['free', free], ['waits', waits], ...known, ['other', rest]] as [Lies, number][]).filter(
    ([n, usd]) => n === 'free' || usd > all * 0.005,
  )
}
