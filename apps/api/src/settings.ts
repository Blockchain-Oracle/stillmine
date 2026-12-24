/** Everything the server is told from outside, read once. A missing secret switches that network off, honestly. */
import { NETWORKS, type NetworkId } from '@stillmine/core/config'

const env = process.env

export interface Settings {
  network: NetworkId
  /** Pays the fees, and gives new wallets their first XLM. */
  secret: string
  /** Accounts that carry actions. Each carries one per block, so this is how many people can act at once. */
  carriers: number
  /** What a new wallet gets, in smallest units. Stellar holds most of it for the wallet's own keys. */
  gift: bigint
  /** New wallets we open per visitor and per day, all visitors together. */
  opens: { each: number; all: number }
  /** Actions we carry for one wallet. */
  acts: { minute: number; day: number }
  /** The most one action may cost us, and how much more for each coin a new wallet brings. */
  most: bigint
  each: bigint
}

const secrets: Record<NetworkId, string | undefined> = {
  testnet: env.TESTNET_SECRET,
  mainnet: env.MAINNET_SECRET,
}
const limits: Record<NetworkId, Omit<Settings, 'network' | 'secret'>> = {
  testnet: {
    carriers: 50,
    gift: 100_000_000n,
    // `pnpm dev` raises the first: there, every visitor is the same computer.
    opens: { each: Number(env.TESTNET_OPENS ?? 20), all: 2_000 },
    acts: { minute: 20, day: 500 },
    most: 20_000_000n,
    each: 2_000_000n,
  },
  mainnet: {
    carriers: 10,
    gift: 50_000_000n,
    opens: { each: 2, all: 25 },
    acts: { minute: 6, day: 60 },
    most: 5_000_000n,
    each: 2_000_000n,
  },
}

export const settings: Settings[] = (Object.keys(NETWORKS) as NetworkId[]).flatMap((network) => {
  const secret = secrets[network]
  return secret && NETWORKS[network].factory ? [{ network, secret, ...limits[network] }] : []
})

export const FILE = env.DATA ?? 'data/stillmine.db'
