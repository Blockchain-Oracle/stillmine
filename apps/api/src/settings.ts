/** Everything the server is told from outside, read once. A missing secret switches that network off, honestly. */
import { BLOCKS, NETWORKS, type NetworkId } from '@stillmine/core/config'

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
  /**
   * What changes may cost us in a day, in smallest units: one wallet's, and everyone's. An everyday one is held at
   * about 0.5 XLM and costs a tenth of that. Past it their own device finishes, so payments never wait for it.
   */
  changes: { each: number; all: number }
  /** Coins we give a contract, for whoever adds them first. */
  coins: { each: number; all: number }
  /** For one wallet in a week: renewals we send, and how often we wake what they need. It needs one in 160 days. */
  renews: number
  wakes: number
  /** Milliseconds between two looks for renewals whose time has come. */
  look: number
  /** The fewest blocks between two renewals of one wallet. Ours are 160 days apart. */
  apart: number
  /** The most one action may cost us, and how much more for each coin a new wallet brings. */
  most: bigint
  each: bigint
  /** The most all of it may cost us in a day. Past it, only what keeps a wallet safe still goes out. */
  spends: bigint
}

const XLM = 10_000_000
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
    changes: { each: Number(env.CHANGES ?? 50) * XLM, all: 2_000 * XLM },
    coins: { each: Number(env.COINS ?? 20), all: 500 },
    renews: Number(env.RENEWS ?? 2),
    wakes: Number(env.WAKES ?? 2),
    look: Number(env.LOOK ?? 60_000),
    // Only the proof of a renewal shortens it, on a server of its own.
    apart: Number(env.APART ?? BLOCKS.renewal / 2),
    most: 20_000_000n,
    each: 2_000_000n,
    spends: 200_000_000_000n,
  },
  mainnet: {
    carriers: 10,
    // Stellar holds 4.5 of it for what a locked wallet keeps, and one stays aside for changes.
    gift: 60_000_000n,
    opens: { each: 2, all: 25 },
    acts: { minute: 6, day: 60 },
    changes: { each: 5 * XLM, all: 50 * XLM },
    coins: { each: 3, all: 20 },
    // A permission outlives its renewal by 13 days, so one put off for a week is still in time.
    renews: 2,
    wakes: 2,
    look: 60_000,
    apart: BLOCKS.renewal / 2,
    most: 5_000_000n,
    each: 2_000_000n,
    // Every new wallet we'd open in a day, and 100 XLM of fees. Changes can use half of those.
    spends: 2_500_000_000n,
  },
}

export const settings: Settings[] = (Object.keys(NETWORKS) as NetworkId[]).flatMap((network) => {
  const secret = secrets[network]
  return secret && NETWORKS[network].factory ? [{ network, secret, ...limits[network] }] : []
})

export const FILE = env.DATA ?? 'data/stillmine.db'
