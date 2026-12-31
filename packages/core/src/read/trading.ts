/**
 * What can be swapped right now: every coin the exchange holds money for, with how much stands behind it. Asked of the
 * exchange itself, because a list in our code would be wrong the day Testnet starts over.
 */
import { EXCHANGE, type NetworkId, NOETHER_DOLLAR, STAND_INS, ZENEX_DOLLAR } from '../config/index.ts'
import type { ListedCoin } from './known.ts'

/** `behind`: XLM on the other side of its deepest pool. Two coins with one name are told apart by it. */
export interface Traded {
  id: string
  behind: number
}

/** One pool as the exchange writes it down. A coin that isn't on Stellar's own system has a name there, not an address. */
interface Pool {
  tokens_str: string[]
  reserves: string[]
  swap_killed: boolean
}
const COIN = /^(native|[a-zA-Z0-9]{1,12}:G[A-Z2-7]{55})$/
const PAGE = 100
/** Enough that somebody could buy a little of it. Less is what a test left behind. */
const LEAST = 1

/** The deepest first. */
export function tradedIn(pools: readonly Pool[]): Traded[] {
  const live = pools.filter(
    (p) =>
      !p.swap_killed && p.tokens_str.every((c) => COIN.test(c)) && p.reserves.every((r) => Number(r) > 0),
  )
  const behind = new Map<string, number>()
  /** XLM one of it brings, in its deepest pool. */
  const each = new Map<string, number>([['native', 1]])
  // Straight for XLM first. Then those that only trade for one of these, as a swap may go through it.
  const from = (known: ReadonlyMap<string, number>) => {
    for (const { tokens_str: ids, reserves } of live)
      for (const [i, id] of ids.entries())
        for (const [j, other] of ids.entries()) {
          const one = known.get(other)
          if (i === j || one === undefined || known.has(id)) continue
          const xlm = (Number(reserves[j]) / 1e7) * one
          if (xlm <= (behind.get(id) ?? 0)) continue
          behind.set(id, xlm)
          each.set(id, xlm / (Number(reserves[i]) / 1e7))
        }
  }
  from(new Map([['native', 1]]))
  from(new Map(each))
  return [...behind]
    .filter(([, xlm]) => xlm >= LEAST)
    .map(([id, xlm]) => ({ id, behind: Math.floor(xlm) }))
    .sort((a, b) => b.behind - a.behind)
}

/** Every pool there is, a hundred at a time. */
export async function readTraded(network: NetworkId): Promise<Traded[]> {
  const page = async (n: number) => {
    const r = await fetch(`${EXCHANGE[network].prices}/pools/?size=${PAGE}&page=${n}`, {
      signal: AbortSignal.timeout(20_000),
    })
    if (!r.ok) throw new Error(`The exchange's pools: ${r.status}`)
    return (await r.json()) as { total: number; items: Pool[] }
  }
  const first = await page(1)
  const pools = [...first.items]
  for (let n = 2; (n - 1) * PAGE < first.total; n++) pools.push(...(await page(n)).items)
  return tradedIn(pools)
}

const [AQUARIUS, BLEND] = [
  'GAHPYWLK6YRN7CVYZOO4H3VDRZ7PVF5UJGLZCSPAEIKJE2XSWF5LAGER',
  'GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56',
]
/**
 * Coins on Testnet whose maker is known: Circle lists its own, and the exchange and the pool hand theirs out themselves.
 * Anyone else there can call a coin anything, and dozens are called BTC.
 * Their pictures are in `logos.ts`.
 */
export const KNOWN_THERE: Record<string, Omit<ListedCoin, 'id' | 'logo'>> = {
  // developers.circle.com/stablecoins/eurc-contract-addresses
  'EURC:GB3Q6QDZYTHWT7E5PVS3W7FUT5GVAFC5KSZFFLPU25GO7VTC3NM2ZTVO': {
    code: 'EURC',
    name: 'Euro Coin',
    by: 'Circle',
  },
  // Our own. They stand in for the real ones, which nobody has there.
  [STAND_INS[0]]: { code: 'BTC', name: 'Bitcoin', by: 'Stillmine' },
  [STAND_INS[1]]: { code: 'ETH', name: 'Ether', by: 'Stillmine' },
  [STAND_INS[2]]: { code: 'EURC', name: 'Euro Coin', by: 'Stillmine' },
  [`USDT:${AQUARIUS}`]: { code: 'USDT', name: 'Tether USD', by: 'Aquarius' },
  [`BTC:${AQUARIUS}`]: { code: 'BTC', name: 'Bitcoin', by: 'Aquarius' },
  [`ETH:${AQUARIUS}`]: { code: 'ETH', name: 'Ether', by: 'Aquarius' },
  [`AQUA:${AQUARIUS}`]: { code: 'AQUA', name: 'Aquarius', by: 'Aquarius' },
  [`DAI:${AQUARIUS}`]: { code: 'DAI', name: 'Dai', by: 'Aquarius' },
  [`USDC:${BLEND}`]: { code: 'USDC', name: 'USD Coin', by: 'Blend' },
  [NOETHER_DOLLAR]: { code: 'USDC', name: 'USD Coin', by: 'Noether' },
  [ZENEX_DOLLAR]: { code: 'USDC', name: 'USD Coin', by: 'Zenex' },
  [`BLND:${BLEND}`]: { code: 'BLND', name: 'Blend', by: 'Blend' },
  [`ICE:${AQUARIUS}`]: { code: 'ICE', name: 'Aquarius ICE', by: 'Aquarius' },
  [`wETH:${BLEND}`]: { code: 'wETH', name: 'Wrapped Ether', by: 'Blend' },
}
