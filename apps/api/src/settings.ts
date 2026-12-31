/** Everything the server is told from outside, read once. A missing secret switches that network off, honestly. */
import { BLOCKS, GIFT, NETWORKS, type NetworkId, SITES } from '@stillmine/core/config'

const env = process.env

/** What we pay in a day for one kind of thing, in smallest units. */
export interface Budget {
  all: bigint
  /** For one wallet, and what's left of that once half the day's money is gone. */
  each: bigint
  late: bigint
  /** Once most of it is gone: enough for whoever has hardly asked for anything, so a crowd can't stop everyone. */
  last: bigint
  /** All wallets together that weren't made through us. */
  strangers: bigint
}

export interface Settings {
  network: NetworkId
  /** Pays the fees, and gives new wallets their first XLM. */
  secret: string
  /** Accounts that carry actions. Each carries one per block, so this is how many people can act at once. */
  carriers: number
  /** With less than this we say that we're running out: enough to pay for what every wallet shares for half a year. */
  low: bigint
  /** What a new wallet gets, in smallest units. Stellar holds most of it for the wallet's own keys. */
  gift: bigint
  /** The most we give away like that in all, ever. After it, only addresses that have their own XLM are opened. */
  gifts: bigint
  /** The most we put down as Stellar's deposit for one wallet, in smallest units. Over it, its owner's own XLM is held. */
  deposit: bigint
  /** New wallets we open per visitor and per day, all visitors together. */
  opens: { each: number; all: number }
  /** The same for an address that has its XLM already. We only make its guard, so these never run out with the others. */
  own: { each: number; all: number }
  /** Actions we carry for one wallet. */
  acts: { minute: number; day: number }
  /**
   * What changes may cost us in a day, in smallest units: one wallet's, everyone's, and all of those together that
   * weren't made through us. An everyday one is held at about 0.5 XLM and costs a tenth of that. Past it their own
   * device finishes, so payments never wait for it.
   */
  changes: { each: number; all: number; strangers: number }
  /** Milliseconds an address stays open for another site. */
  stays: number
  /** Coins we give a contract, for whoever adds them first. */
  coins: { each: number; all: number }
  /** For one wallet in a week: renewals we send, and how often we wake what they need. It needs one in 160 days. */
  renews: number
  wakes: number
  /** Milliseconds between two looks for renewals whose time has come. */
  look: number
  /** The fewest blocks between two renewals of one wallet. Ours are 160 days apart. */
  apart: number
  /** One isn't sent while every permission it renews lasts longer than this many blocks. */
  soon: number
  /** The most one action may cost us, and how much more for each coin a new wallet brings. */
  most: bigint
  each: bigint
  /**
   * What payments may cost us in a day. On Mainnet one costs 0.002 to 0.045 XLM, and on Testnet up to about 0.1. Past it nothing else stops: a day of
   * gifts, changes or renewals never uses up what people pay with, and paying never uses up what keeps a wallet safe.
   */
  pays: Budget
  /** Letting a device in and cutting one off, the same way. They go on when payments have stopped. */
  safety: Budget
  /** Making wallets, until their address is locked. Each coin somebody brings adds a little to `each`. */
  starts: Budget
  /** Handing over dollars that came from another network. One costs about 0.005 XLM. */
  brings: Budget
  /** Renewals, and waking what they need. One left out is tried again later: there are 13 days for it. */
  renewals: Pick<Budget, 'all' | 'strangers'>
}

const XLM = 10_000_000
const secrets: Record<NetworkId, string | undefined> = {
  testnet: env.TESTNET_SECRET,
  mainnet: env.MAINNET_SECRET,
}
/**
 * Stellar charges for the room an entry takes, and a new one is paid for in advance: 7 days on Testnet, and 120
 * on the real one. So what makes new entries costs up to 17 times more there, and a payment costs about the same.
 */
export const limits: Record<NetworkId, Omit<Settings, 'network' | 'secret'>> = {
  testnet: {
    carriers: 50,
    low: 1_000_000_000n,
    gift: GIFT.testnet,
    // In whole XLM. Only the proof of a wallet that opens with its owner's own takes them all away.
    gifts: BigInt(env.GIFTS ?? 100_000_000) * 10_000_000n,
    deposit: 300_000_000n,
    // `pnpm dev` raises the first: there, every visitor is the same computer.
    opens: { each: Number(env.TESTNET_OPENS ?? 20), all: 2_000 },
    own: { each: Number(env.TESTNET_OPENS ?? 20), all: 2_000 },
    acts: { minute: 20, day: 500 },
    changes: { each: Number(env.CHANGES ?? 50) * XLM, all: 2_000 * XLM, strangers: 500 * XLM },
    // Only the proof shortens it.
    stays: Number(env.STAYS ?? SITES.open),
    coins: { each: Number(env.COINS ?? 20), all: 500 },
    renews: Number(env.RENEWS ?? 2),
    wakes: Number(env.WAKES ?? 2),
    look: Number(env.LOOK ?? 60_000),
    // Only the proof of a renewal shortens it, on a server of its own.
    apart: Number(env.APART ?? BLOCKS.renewal / 2),
    soon: Number(env.SOON ?? BLOCKS.renewal / 2),
    most: 20_000_000n,
    each: 2_000_000n,
    pays: {
      ...{ all: 200_000_000_000n, each: 1_000_000_000n, late: 200_000_000n, last: 20_000_000n },
      strangers: 50_000_000_000n,
    },
    safety: {
      ...{ all: 200_000_000_000n, each: 200_000_000n, late: 100_000_000n, last: 20_000_000n },
      strangers: BigInt(env.SAFETY ?? 5_000_000_000),
    },
    starts: {
      all: 200_000_000_000n,
      each: 100_000_000n,
      late: 100_000_000n,
      last: 20_000_000n,
      strangers: 0n,
    },
    brings: {
      ...{ all: 20_000_000_000n, each: 100_000_000n, late: 20_000_000n, last: 2_000_000n },
      strangers: 5_000_000_000n,
    },
    renewals: { all: 50_000_000_000n, strangers: 5_000_000_000n },
  },
  mainnet: {
    carriers: 10,
    low: 200_000_000n,
    // Stellar holds 4.5 of it for what a locked wallet keeps, and one stays aside for changes.
    gift: GIFT.mainnet,
    // 25 wallets. `MAINNET_GIFTS` is in whole XLM.
    gifts: BigInt(env.MAINNET_GIFTS ?? 150) * 10_000_000n,
    // Nine coins beside dollars.
    deposit: 100_000_000n,
    // Whoever makes one can walk off with its XLM, so this is also the most that can be carried away in a day.
    opens: { each: 2, all: Number(env.MAINNET_OPENS ?? 25) },
    own: { each: 5, all: 200 },
    acts: { minute: 6, day: 60 },
    changes: { each: 5 * XLM, all: 50 * XLM, strangers: 10 * XLM },
    stays: SITES.open,
    coins: { each: 3, all: 20 },
    // A permission outlives its renewal by 13 days, so one put off for a week is still in time.
    renews: 2,
    wakes: 2,
    look: 60_000,
    apart: BLOCKS.renewal / 2,
    soon: BLOCKS.renewal / 2,
    // The dearest is 1.2 XLM: a new safe for two keys, in a wallet that has only paid for four months. `settings.test.ts`
    // has what each costs. Stellar's price is at its lowest, and goes up when it holds more than it does now.
    most: 20_000_000n,
    each: 2_000_000n,
    pays: {
      all: 1_000_000_000n,
      each: 30_000_000n,
      late: 5_000_000n,
      last: 2_000_000n,
      strangers: 300_000_000n,
    },
    // 0.5 XLM for backup words, and up to 1 for shutting out a device. A wallet does a few in its life.
    safety: {
      all: 1_000_000_000n,
      each: 30_000_000n,
      late: 20_000_000n,
      last: 15_000_000n,
      strangers: 250_000_000n,
    },
    // About 0.7 XLM each.
    starts: {
      all: 300_000_000n,
      each: 15_000_000n,
      late: 15_000_000n,
      last: 10_000_000n,
      strangers: 0n,
    },
    brings: {
      all: 300_000_000n,
      each: 5_000_000n,
      late: 2_000_000n,
      last: 1_000_000n,
      strangers: 80_000_000n,
    },
    renewals: { all: 500_000_000n, strangers: 100_000_000n },
  },
}

export const settings: Settings[] = (Object.keys(NETWORKS) as NetworkId[]).flatMap((network) => {
  const secret = secrets[network]
  return secret && NETWORKS[network].factory ? [{ network, secret, ...limits[network] }] : []
})

export const FILE = env.DATA ?? 'data/stillmine.db'

/** Nothing new goes into Zenex while this is set. Closing there, and taking money back, always goes on. */
export const ZENEX_OFF = !!env.ZENEX_OFF

/** Wallets on phones, through WalletConnect. Without a project number they're off, and everything else works. */
export const PHONES = {
  project: env.WALLETCONNECT_PROJECT_ID,
  /** The website, exactly as people have it open. A wallet shows it, and signs for no other. */
  site: env.SITE ?? 'https://stillmine.xyz',
}
/**
 * Where a wallet on a phone may be connected. Our server holds that line and writes what the wallet is asked to sign.
 * The device checks the outcome on Stellar, but only afterwards. So whoever took our server over could ask for something
 * else, and Mainnet has to wait until the person's own device writes every question and locks it.
 */
const PHONES_ON: readonly NetworkId[] = ['testnet']
export const phonesOn = (network: NetworkId) => !!PHONES.project && PHONES_ON.includes(network)
/** Stellar's networks, the way WalletConnect writes them. */
export const CHAINS: Record<NetworkId, string> = { testnet: 'stellar:testnet', mainnet: 'stellar:pubnet' }
