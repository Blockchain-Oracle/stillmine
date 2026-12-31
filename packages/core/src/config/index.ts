/** Every address, limit and time the wallet uses, once, per network. Only `others.ts` holds more: networks beside Stellar. */

import { EXPLORER } from './links.ts'

export * from './links.ts'

export type NetworkId = 'mainnet' | 'testnet'

export interface Network {
  id: NetworkId
  name: string
  passphrase: string
  /** Account state and history. Read over plain HTTP, so Home never loads Stellar's library. */
  horizon: string
  /** Contract state and sending, best first. */
  rpc: readonly string[]
  /** Makes every guard. Its address, with a person's first key, gives the guard's address: never change it. */
  factory: string
  /** The ones before it. Whoever made a wallet there still finds it with their key. */
  before?: readonly string[]
  /** Public record of a transaction or an account. */
  explorer: string
  /** Only testnet gives away money. */
  friendbot?: string
}

export const NETWORKS: Record<NetworkId, Network> = {
  mainnet: {
    id: 'mainnet',
    name: 'Mainnet',
    passphrase: 'Public Global Stellar Network ; September 2015',
    horizon: 'https://horizon.stellar.org',
    rpc: [
      'https://soroban-rpc.mainnet.stellar.gateway.fm',
      'https://mainnet.sorobanrpc.com',
      'https://rpc.lightsail.network',
    ],
    factory: 'CAYQXIBW4P3VNMSCCKWJMV35NS2AITQQAQAYOOI5BI6G6JL7EQMB4EZY',
    explorer: EXPLORER.mainnet,
  },
  testnet: {
    id: 'testnet',
    name: 'Testnet',
    passphrase: 'Test SDF Network ; September 2015',
    horizon: 'https://horizon-testnet.stellar.org',
    rpc: ['https://soroban-testnet.stellar.org'],
    factory: 'CCF73X7FHMR3YBKN2C6NDPYHP5IQ526AWZC633UFN3ZQA7ZR3DV2RSDA',
    before: ['CDRPE2OIJZAB3UF5OUKFOVA3YE73WJGTZVIUE63H6KDWZ2KAYYZY7XU3'],
    explorer: EXPLORER.testnet,
    friendbot: 'https://friendbot.stellar.org',
  },
}

/** Where a new wallet is made. Testnet gives everybody coins to try all of it with. Mainnet is one switch away. */
export const FIRST_NETWORK: NetworkId = 'testnet'

/** Our own accounts, which open wallets and give Testnet money. Shown by our name, never as a stranger's address. */
export const OURS: readonly string[] = [
  'GC52CHS62ZHXSZEJOYTVBUKZZI5AG3BNFTDFGNHCODLEMFLQDRAI7K7M',
  'GDMCNTKC6K6F2DVYAQVJR2ONGCWKMMDOM2SLOPSTMVBCSQFGHJQEQMV7',
  // Mainnet.
  'GBJLJZUGDDQ6EBTMLQR3EXVERBDNQCM2LGNOLFJYYY2I7JQDDW2NLX7M',
]

/** Fingerprints of every guard version we've released. Our server pays for these and no others. */
export const GUARD_CODES: readonly string[] = [
  'cca990510529bd7d6860adefcb7b89f8c77e5a1ec889670405a87d9e6df43de0',
  // Without `home`. Only on Testnet.
  '7351df8f99b4b1bbf6335078767a3a17d3ab552e05bef38b1703e4926a32494e',
]
/** Guards of these can't send home what somebody else paid them. The owner's next action does it. */
export const NO_HOME: readonly string[] = ['7351df8f99b4b1bbf6335078767a3a17d3ab552e05bef38b1703e4926a32494e']
/** Fingerprint of the factory that was reviewed. It makes every guard, so nothing else goes on mainnet. */
export const FACTORY_CODE = 'a23d3572cf57c30d428999eb9784a11623d5915f4d4c8b0da6c079f5ec61e235'

/** Milliseconds, unless the name says otherwise. The states these belong to are in the flow and read folders. */
export const TIME = {
  /** Stellar closes a block about this often. */
  block: 5_000,
  /** One request to a public service, before it counts as no answer. */
  request: 10_000,
  /** A public server with a full queue is asked again after each of these. */
  full: [400, 900, 1_800],
  /** Refresh while a screen is open and the live line is down. */
  refresh: 30_000,
  /** Our server makes the one list of prices this often. */
  market: 60_000,
  /** The pool's rate, for somebody who has nothing there and isn't looking at it. */
  pool: 300_000,
  /** A balance older than this says when it was read. Longer than any refresh, so the line never flashes. */
  old: 90_000,
  /** Unused this long, it locks itself: 12 hours. Every payment asks for the passkey anyway. */
  lock: 43_200_000,
  /** A dry run older than this is done again before asking for Face ID. */
  prepared: 30_000,
  /** On the same step this long: "longer than usual", then "still checking". */
  slow: 10_000,
  still: 20_000,
  /** Asking our server about a running action when the live line is down. */
  follow: 5_000,
  /** Asking Stellar itself, at most this often. */
  judge: 2_500,
  /** Our server says it's done: how soon to look at Stellar again when a slower server of theirs hasn't seen it yet. */
  seen: 500,
  /** Its public record runs a second or two behind. How often to look for something that's surely coming. */
  record: 1_000,
  /** Between two networks it takes seconds. Past this it's looked at less often, and said to take longer. */
  across: 90_000,
  /** "Try again" keeps the action's number, and is offered for this long. */
  retry: 1_800_000,
  /** Making a wallet takes about 15 seconds. Past this, we say it's slow. */
  making: 25_000,
  /** With an address they already had it's under a minute, and more if there's a lot to end. */
  bringing: 90_000,
  /** How long a new device can be let in with one link. */
  pairing: 15 * 60_000,
  /** Permissions that end this soon: our own renewal should have been there long before, so they can do it. */
  renews: 10 * 86_400_000,
  /** The same payment twice within this time asks first. */
  same: 600_000,
} as const

/** Stellar's own clock: blocks, one about every five seconds. */
export const BLOCKS = {
  /** An approval can be used for this long, then never again. */
  approval: 24,
  /** An action's number works this long after it was made. The guard enforces it. */
  number: 8_640,
  /** Stellar remembers a used approval at least this long after it ended. The shorter of the two networks. */
  nonceKept: 600,
  /** Permission for the guard to move coins: 173 days. Stellar's most is 180. */
  lease: 3_000_000,
  /** Days between one waiting renewal and the next: 160. */
  renewal: 2_764_800,
} as const

/** XLM a wallet can't spend, in smallest units. Stellar holds half an XLM for each thing an address keeps. */
export const RESERVE = {
  each: 5_000_000n,
  /** Kept aside by us, so a locked wallet can always afford a change: adding a device, a coin, new words. */
  change: 10_000_000n,
  /** The least that opens an address nobody has used. */
  opens: 10_000_000n,
} as const

/**
 * What a one-time address gets beside the money, in smallest units: 1 XLM to exist, half more for a coin, and a bit for
 * its own fee if it has to send by itself. All of it comes home. History knows a payment to an exchange by these two
 * numbers, so an old payment would read wrong if they ever changed.
 */
export const HELPER = {
  xlm: 11_000_000n,
  coin: 16_000_000n,
  /** Offered for a place in a block, for each step it takes. */
  fee: 100_000,
  /** Papers beyond the blocks its money can land in, for when one is refused. */
  spare: 8,
  /** Blocks one try signed by its own key can still land in: about a minute, counted by Stellar and not by this device. */
  tries: 12,
  /** Blocks. The exchange can be paid for about an hour. After that the money can only go home, which it does. */
  lasts: 744,
} as const

/**
 * Money by link. The minute it goes back is added to the bit of XLM that goes along, in smallest units. So everyone reads
 * the same date from Stellar's public record, and nobody has to be believed about it.
 */
export const LINK = {
  /** Minutes are counted from here. Never change it: every link out there would get another date. */
  since: Date.UTC(2026, 0, 1),
  /** Where the bit for XLM would become the bit for a coin: the middle of 2035. */
  most: Number(HELPER.coin - HELPER.xlm),
  /** What they can choose, and what it is unless they do. */
  days: [1, 7, 30],
  usual: 7,
  /** In minutes: the approval has to be over by then, and money shouldn't sit outside a wallet for months. */
  shortest: 4,
  longest: 31 * 1_440,
  /** Papers of each kind that bring it home. One does it. The others are for when one is refused. */
  papers: 4,
  /** Written with the payment when it's taken, so a wallet knows where to look for who sent it. */
  memo: 'Sent by link',
} as const
export const minuteOf = (at: number) => Math.ceil((at - LINK.since) / 60_000)
export const atMinute = (minute: number) => LINK.since + minute * 60_000
/** So many days from now, on the next whole hour: easier to read, and the same for everyone who writes one this hour. */
export const minuteIn = (days: number, now: number) => Math.ceil(minuteOf(now) / 60 + days * 24) * 60

/** Circle's own dollar, on both networks. */
export const USDC = {
  mainnet: 'USDC:GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN',
  testnet: 'USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5',
} as const

/** Networks beside Stellar that dollars come from and go to. Circle's own bridge knows each by a number. */
export type KinId = 'ethereum' | 'base' | 'arbitrum' | 'polygon' | 'optimism' | 'avalanche' | 'arc'
/** The first ones are Ethereum's family: one address works on all of them, and one kind of wallet. Solana has its own. */
export type OtherId = KinId | 'solana'
/** Where a wallet for other networks can send from, and its address on each of them. */
export type Shows = Partial<Record<OtherId, string>>
export const OTHERS: Record<OtherId, { name: string; number: number }> = {
  ethereum: { name: 'Ethereum', number: 0 },
  base: { name: 'Base', number: 6 },
  arbitrum: { name: 'Arbitrum', number: 3 },
  polygon: { name: 'Polygon', number: 7 },
  optimism: { name: 'Optimism', number: 2 },
  avalanche: { name: 'Avalanche', number: 1 },
  arc: { name: 'Arc', number: 26 },
  solana: { name: 'Solana', number: 5 },
}
export const otherBy = (number: number) =>
  (Object.keys(OTHERS) as OtherId[]).find((id) => OTHERS[id].number === number)
/**
 * Circle's bridge on Stellar. `takes` is where dollars leave, and `gives` hands over the ones that come. They're made
 * new here and taken out of the world there, so no pool of anyone's money stands in between.
 */
export const BRIDGE: Record<NetworkId, { number: 27; takes: string; gives: string }> = {
  mainnet: {
    number: 27,
    takes: 'CAE2G5Z77UP7GYPYGFOWFGW7C7J6I4YP2AFGSADRKQY62SYUFLPNFTXL',
    gives: 'CBZL2IH7F6BIDAA3WBNXYKIXSATJGMSW7K5P5MJ6STX5RXN47TZJDF5T',
  },
  testnet: {
    number: 27,
    takes: 'CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP',
    gives: 'CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ',
  },
}

/** The most one call on a stranger's contract may cost the person, in smallest units. A usual one costs a tenth of it. */
export const DEAREST = 5_000_000n

/** The dollar that Blend's own pool on Testnet uses. It's another one than everyone else's there. */
export const BLEND_DOLLAR = 'USDC:GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56'
/** The one Noether's market works in on Testnet. It gives them out itself. */
export const NOETHER_DOLLAR = 'USDC:GCKIUOTK3NWD33ONH7TQERCSLECXLWQMA377HSJR4E2MV7KPQFAQLOLN'
/** And the one Zenex works in there. Its own site hands them out. */
export const ZENEX_DOLLAR = 'USDC:GCLSQU55UGBZQITOD4JFGEMIFAAUZSHZ6V2BK7BQNZ2F76V5KNXLOUGC'

/** Circle's euro. */
const EURO = 'EURC:GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2'
/** The same on Testnet. */
const EURO_THERE = 'EURC:GB3Q6QDZYTHWT7E5PVS3W7FUT5GVAFC5KSZFFLPU25GO7VTC3NM2ZTVO'
/** Whoever makes our own coins on Testnet. Nobody there sells Bitcoin, Ether or a euro at a price that means anything. */
const OURS_THERE = 'GA65UXERDWVYNWEBE7JN3HC5FAY3BXHXRDLBOLOAEQ3VTG6UPGIK3VWM'
export const STAND_INS = [`BTC:${OURS_THERE}`, `ETH:${OURS_THERE}`, `EURC:${OURS_THERE}`] as const

/** What makes a price worth showing, and which test coins stand for a real one. Euro checked with Circle's list, 2026-12-24. */
export const MARKET = {
  /** Dollars that changed hands in the last day of trading. Less, and nobody can say what it's worth. */
  least: 1_000,
  /** Dollars of the newest trades a price is made of, so a tiny one at a silly price changes nothing. */
  enough: 250,
  /** Dollars behind each point of a line. Less than for a price, or a small coin's line would be a flat one. */
  shows: 25,
  /** So many times more, or less, than what was paid just before and after isn't a price but a mistake, or a trick. */
  wild: 3,
  /** Milliseconds. A coin nobody bought for a week has no price. */
  old: 604_800_000,
  /** Prices asked for at once. */
  most: 40,
  same: {
    [USDC.testnet]: USDC.mainnet,
    [BLEND_DOLLAR]: USDC.mainnet,
    [NOETHER_DOLLAR]: USDC.mainnet,
    [ZENEX_DOLLAR]: USDC.mainnet,
    // Before Circle's own: whoever buys a euro there gets one that has a price.
    [STAND_INS[2]]: EURO,
    [EURO_THERE]: EURO,
    [STAND_INS[0]]: 'BTC:GDPJALI4AZKUU2W426U5WKMAT6CN3AJRPIIRYR2YM54TL2GDWO5O2MZM',
    [STAND_INS[1]]: 'ETH:GBFXOHVAS43OIWNIO7XLRJAHT3BICFEIKOJLZVXNT572MISM4CMGSOCC',
  } as Record<string, string>,
} as const

/** Our own collection on Testnet, where anyone can have one made. `prove/stones.ts` puts it there. */
export const STONES: Partial<Record<NetworkId, string>> = {
  testnet: 'CBY4UBOCRBXIFPSGU2SGDLZXCNYP2PUP3IGSFQ4HYCFM7OICS3THPS7D',
}

/** What a new wallet can hold from its first minute. */
export const FIRST_COINS: Record<NetworkId, readonly string[]> = {
  mainnet: ['native', USDC.mainnet],
  testnet: ['native', USDC.testnet],
}

/**
 * The most coins one permission, and each renewal of it, can carry. 41 worked on testnet, 2026-12-24. Every coin adds
 * 0.036 XLM to what we pay.
 */
export const MOST_COINS = 40

/**
 * The exchange people swap on. `router` moves the coins, and `prices` finds the way with the most at its end. Both from
 * its own documentation, 2026-12-24. `pools`: how many a swap may go through. The first number is asked for first, and
 * the next one only when these two have never met. On Testnet the pools in between hold play money at prices that mean
 * nothing, so a straight way always wins there (looked at 2026-12-26).
 */
export const EXCHANGE: Record<NetworkId, { router: string; prices: string; pools: readonly number[] }> = {
  mainnet: {
    router: 'CBQDHNBFBZYE4MKPWBSJOPIYLW4SFSXAXUTSXJN76GNKYVYPCKWC6QUK',
    prices: 'https://amm-api.aqua.network',
    pools: [3],
  },
  testnet: {
    router: 'CBCFTQSPDBAIZ6R6PJQKSQWKNKWH2QIV3I4J72SHWBIK3ADRRAM5A6GD',
    prices: 'https://amm-api-testnet.aqua.network',
    pools: [1, 3],
  },
}
/**
 * Our own market on Testnet: one pool on that exchange for each coin, against Circle's dollar. Everybody else's hold the
 * same coins at five prices at once, so there a swap between these goes through ours and nowhere else, and our server
 * keeps them at what the coin costs on Mainnet. `index`: the exchange's name for this kind of pool. Made by
 * `apps/api/tools/market.ts`, 2026-12-30.
 */
const NARROW = '24f9c991c44acf33fff5f44031c40385d235dc212d7379e824ba3db1c35371f3'
export const OUR_POOLS: Partial<Record<NetworkId, Record<string, { pool: string; index: string }>>> = {
  testnet: {
    native: { pool: 'CCY6DRXAKQULTNHQNNABG4A7Y6XQRK5KJM6OCY5YVCNIQIP5XLJZZPOF', index: NARROW },
    [STAND_INS[0]]: { pool: 'CAFOCYSVIVH6QMLMRKHP26VXY7ANSEQE2VVOBKZXFOPAQ5ZR52CXGRJ3', index: NARROW },
    [STAND_INS[1]]: { pool: 'CAU7OVTJ4KBZU3HQOIBOOJJFES3PZAGBOTMH76P4UBBZROFPN5ETRZ3Z', index: NARROW },
    [STAND_INS[2]]: { pool: 'CB4AQ76GW4T43VSB2VWVBTG3YWJAXZEIVWRRDWP6DA7PYRTUVSID6VPZ', index: NARROW },
    // Its other side is a dollar too, so whoever trades at Noether pays with the dollar they have.
    [NOETHER_DOLLAR]: { pool: 'CBK2CS7WUFB43GSCSDEPINEWC4DUH4BK24BUM6WCGHPC7P5URW4UZBM4', index: NARROW },
    // And whoever lends there, or pays a loan back.
    [BLEND_DOLLAR]: { pool: 'CAOREE2LUVLOXAIMD7VO4SDUKFIB4VFCG5QO35IWVGMDMQGCJWWOGKYQ', index: NARROW },
  },
}
export const SWAP = {
  /** Milliseconds a price is shown before it's asked for again. */
  fresh: 15_000,
  /** How far it may still move against them, in hundredths of a percent. Beyond that nothing happens. */
  moves: [50, 100, 300],
  usual: 100,
  /** Losing this part of the money to the price is said, and from the second on it has to be meant. */
  warns: 0.03,
  asks: 0.1,
} as const

/**
 * The one pool people lend to and borrow from here, on both networks one of Blend's own v2.1: the money that stands in
 * for losses in v2 was drained in August 2026. A pool is v2.1 when what stands behind it is (checked 2026-12-28, with
 * the addresses in Blend's own app): `CCS4AZ5O…` on Mainnet and `CBGSFY6N…` on Testnet. `lends`: what can be lent. Hardly
 * anyone borrows XLM on Mainnet, so lending it there brings nothing. On Testnet the pool has a dollar of its own.
 * `reward` is the coin it pays on top, for as long as it does.
 */
export const LEND: Record<
  NetworkId,
  {
    pool: string
    /** Every coin of the pool we use, and the contract it goes by there. The pool has more, and we leave those alone. */
    coins: Record<string, string>
    lends: string[]
    borrows: string
    reward: string
  }
> = {
  mainnet: {
    pool: 'CBAKAZUEJBAFA2DCGBRS2WKJT3FNIMJBHTFL76AY7XMAVEINQNNIQWAO',
    coins: {
      native: 'CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA',
      [USDC.mainnet]: 'CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75',
      [EURO]: 'CDTKPWPLOURQA2SGTKTUQOWRCBZEORB4BWBOMJ3D3ZTQQSGE5F6JBQLV',
    },
    lends: [USDC.mainnet, EURO],
    borrows: USDC.mainnet,
    reward: 'BLND:GDJEHTBE6ZHUXSWFI642DCGLUOECLHPF3KSXHPXTSTJ7E3JF6MQ5EZYY',
  },
  testnet: {
    pool: 'CB3447A446DY3USGWPIDXTNQHF5EX24XDQA2EN6TAZP62JTPBTNOA52Q',
    coins: {
      native: 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC',
      [BLEND_DOLLAR]: 'CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU',
    },
    lends: [BLEND_DOLLAR, 'native'],
    borrows: BLEND_DOLLAR,
    reward: 'BLND:GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56',
  },
}
/**
 * Vaults somebody else runs, on Upshift's own contract. Whoever puts money in holds shares of it, and only they can turn
 * them back. Read from Stellar on 2026-12-30: both hand money back at once, as far as it lies in the vault itself.
 */
export type VaultId = 'gami' | 'gami-xlm' | 'pot'
export interface VaultAt {
  at: string
  coin: string
  /** That coin's own contract. */
  is: string
  /** The coin a share is, where it's one of its own and the vault has to be allowed to take it back. */
  shares?: string
}
export const VAULTS: Partial<Record<NetworkId, Partial<Record<VaultId, VaultAt>>>> = {
  mainnet: {
    gami: {
      at: 'CCL3WITWFFXIHV2I52ECV5DPIEOFSTU3PBPR53ILPLF2IP5KHECXRUTY',
      coin: USDC.mainnet,
      is: LEND.mainnet.coins[USDC.mainnet] ?? '',
    },
    'gami-xlm': {
      at: 'CC6TRAPQD3NK7THUKWPV5SL2JHKQGNXZVB6S6MVYFSLRWAKEFUWZKZ7J',
      coin: 'native',
      is: LEND.mainnet.coins.native ?? '',
    },
  },
  // The other side of the traders at Noether. It pays the ones who win, and keeps what the others lose.
  testnet: {
    pot: {
      at: 'CBSWA5P75NGV2LP5KOY7A7LOAX2CENI5OYBSJ5IVLHENKQJF2I3ZBSYE',
      coin: NOETHER_DOLLAR,
      is: 'CA63EPM4EEXUVUANF6FQUJEJ37RWRYIXCARWFXYUMPP7RLZWFNLTVNR4',
      shares: 'CADEAZ3TT5SIGJVBIWMMWC4TFZKPKGPGGJ6O4JGAAZTLR6MIBDRBQ4H5',
    },
  },
}
export const EARN = {
  /** A loan is covered this many times when it's made. The pool itself would go down to once. */
  covers: 1.5,
  /** What they can choose instead, for a price that may fall further before anything is sold. */
  more: [1.5, 2, 3],
  /** Put down on top of that, because a price moves while they read. */
  over: 1.01,
  /** Below this it's said on Home, before anything is sold. */
  warns: 1.25,
  /** From here on it's said in red, and told a second time: so little may Lumens still fall. */
  near: 0.1,
  /** A sale that already runs is only called off when the loan is covered this often afterwards. Blend wants 1.00001. */
  frees: 1.02,
  /** Nobody borrows on a price older than this, in milliseconds, or this far from the market's. */
  stale: 600_000,
  off: 0.03,
  /** Lending more than this part of what can be taken out is said: it could take a while to get back. */
  much: 0.1,
  /** Paying everything back takes this much more than is owed, because it grows by the second. It comes back at once. */
  spare: 0.0005,
  /** Rewards worth showing, in the reward's smallest units. Less isn't worth a passkey. */
  pays: 100_000n,
} as const

/** Reflector's prices of large coins. They're the same on both networks, and they decide the rounds of Up or Down. */
export const ORACLE = {
  testnet: 'CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63',
  mainnet: 'CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN',
} as const satisfies Record<NetworkId, string>
/** Up or Down. `at` is our own contract, which nobody can change, and `coin` is what bets are made in. */
export const ROUNDS: Partial<Record<NetworkId, { at: string; coin: string }>> = {
  testnet: { at: 'CC5Y5C6M4HQGSVEAQI4CFQTJIPK3NBBYAH6LM3FD74POR6LNCGO3GSLD', coin: USDC.testnet },
  mainnet: { at: 'CCHY7BQ5W3JDISEHHSOZ3OJ6KQNTORN265KIBPPOTFBQRYM7SVTD5ECI', coin: USDC.mainnet },
}
/** Fingerprint of its code. */
export const ROUNDS_CODE = 'c16d3751e3f7389bbb70fe39a388cab1017901761b4caa13e6788d7595ef881e'
export type RoundCoin = 'BTC' | 'ETH' | 'SOL' | 'XRP' | 'XLM'
export const ROUND = {
  /** `moves`: how far each usually goes in a minute, as a part of its price. Counted over 3.5 days, 2026-12-30. */
  coins: {
    BTC: { name: 'Bitcoin', moves: 0.00066 },
    ETH: { name: 'Ether', moves: 0.00072 },
    SOL: { name: 'Solana', moves: 0.00071 },
    XRP: { name: 'XRP', moves: 0.00069 },
    XLM: { name: 'Lumens', moves: 0.00076 },
  } satisfies Record<RoundCoin, { name: string; moves: number }>,
  /** How long one can run. */
  minutes: [5, 15, 60, 240, 1_440] as readonly number[],
  /** Seconds. Reflector's price is the average of this long, so betting closes this long before a round starts. */
  step: 300,
  /**
   * Gets what's kept. It's written into the contract, and it's the same address on both networks. Where it can't take
   * dollars yet, they wait for it in the contract.
   */
  house: 'GBCSLUH3G5WNJBLY2OPCDRK2DZOUWBTWTVHYLPBTNTYOYDTV4PJOMVLI',
  /** Kept of what's won, never of what's put in, in hundredths. */
  ours: 3n,
  dollar: 10_000_000n,
  least: 10_000_000n,
  /** For one person in one round. Written into the contract. */
  most: { testnet: 10_000_000_000n, mainnet: 100_000_000n } satisfies Record<NetworkId, bigint>,
  /** Rounds one wallet can be in at once, and people paid in one step. */
  open: 20,
  paid: 20,
} as const

/** The coins somebody can be long or short on, by the public price's own names. */
export type TradeCoin = keyof typeof TRADE.coins
export const TRADE = {
  coins: {
    ...{ BTC: 'Bitcoin', ETH: 'Ether', XLM: 'Lumens', SOL: 'Solana', XRP: 'XRP', ADA: 'Cardano', BNB: 'BNB' },
    ...{ TRX: 'Tron', HYPE: 'Hyperliquid', DOGE: 'Dogecoin', ZEC: 'Zcash', LINK: 'Chainlink' },
    ...{ BCH: 'Bitcoin Cash', LTC: 'Litecoin' },
  },
  /** We offer up to ten times. Noether allows 25, and ends those 2% away. */
  most: 10,
  /** Whole units of a dollar, of which there are ten million. */
  dollar: 10_000_000n,
  least: 100_000_000n,
  /** Twice Lumens through Blend: with less, a stop far away couldn't finish. */
  leastTwice: 150_000_000n,
  /**
   * Blend counts Lumens at 75% and dollars at 95%, whichever of them stands behind the loan and whichever is owed. From
   * its pool on Mainnet, 2026-12-31. It's for a trade that isn't open yet; one that's open is read from the pool.
   */
  counts: 0.75 * 0.95,
  biggest: 1_000_000_000_000n,
  /** How far the price may move against them while they approve, in hundredths of a percent. */
  moves: 100,
  /** Noether takes no price older than a minute. Milliseconds, with time to spare for getting there. */
  fresh: 20_000,
  /** What a stop may be off by at Noether, in hundredths of a percent. It closes at the price it finds. */
  slips: 10_000,
  /** The last quarter of the way to its end: the page turns red. */
  near: 0.25,
} as const
/** Noether: long and short on 14 coins. From its own `/v1/health` and code, 2026-12-30. */
export const NOETHER: Partial<
  Record<NetworkId, { market: string; router: string; vault: string; coin: string }>
> = {
  testnet: {
    market: 'CBHHWFAYLB3SXJCE232DC6WNSK74IBEOROAGCI2AFBA2H5NQOH2KYKNN',
    router: 'CBDVQKYEN6QMRGQZC77DFYEQXQHDMCVJ3TPBJKNERJVMIESA6GQT44LG',
    vault: 'CBSWA5P75NGV2LP5KOY7A7LOAX2CENI5OYBSJ5IVLHENKQJF2I3ZBSYE',
    // Circle's dollar is changed into these on the way, one for one.
    coin: NOETHER_DOLLAR,
  },
  // Paused until its audit is done. The buttons come by themselves the day it opens.
  mainnet: {
    market: 'CBC2XPFPI2DI7CVGRHDLVIHENIPFJJOGSUPAHLWZ43UTHK5TFJVIHJTC',
    router: 'CDQ3IIOHD3ROBIJGMAQY7XNXOOJMJVUNVJKISZKRL2HDXS2OVRRK3FJZ',
    vault: 'CCKLYRVPC7V3N46C22MOPGLPWFLMCBTEZXLFH6USLMOUI34M2TIGBJZG',
    coin: USDC.mainnet,
  },
}
/**
 * Zenex: long and short on Lumens, against a pot of dollars that others put in. An order goes in, and a few seconds
 * later Zenex fills it at a price only its own machine can bring. From its contracts and docs, 2026-12-31.
 */
export const ZENEX: Partial<Record<NetworkId, { market: string; coin: string }>> = {
  testnet: {
    market: 'CDNT4MLYK7FDJJIPMAWZQZ2IM2OOTSP7UVCO6WFLX6MMSXC3MGEWT5F4',
    coin: ZENEX_DOLLAR,
  },
  mainnet: {
    market: 'CCFAGINF6GMNNPIHXDIUM6KOSDMTKIU5J67O5Y75MGOJAYVOVHYUP5ZB',
    coin: USDC.mainnet,
  },
}
/** What an order at Zenex is held to. Dollars are whole units. */
export const ORDER = {
  /** A cent for each, also for one that closes and for a stop. It comes back when the order is taken off. */
  costs: 100_000n,
  /** Bought along when another coin pays, so there's a cent to close with, and one for a stop. */
  spare: 200_000n,
  least: 10_000_000n,
  /** Nobody outside has checked its newest code, so no more than $200 goes into one. */
  most: 2_000_000_000n,
  /** What it's about at most. Zenex's own limit. */
  biggest: 20_000_000_000n,
  /** Of what it's about, for opening and again for closing. In ten-thousandths. */
  takes: 7n,
  /** It ends when this part of its size is left. In ten-thousandths. */
  ends: 100n,
  /** Seconds before it can be closed. */
  locked: 30,
  /** Blocks it may still wait once the approval for it can't land anymore. After that nobody fills it. */
  waits: 12,
  /** A stop waits for as long as the trade is there. */
  forever: 4_294_967_295,
} as const
/** The signed prices Noether decides by. Anybody may bring it the newest one. */
export const SIGNED_PRICES = 'https://api.noeracle.org'
/** Fingerprints of both: what makes one, and the one that holds a trade. */
export const POCKETS_CODE = 'db0fe0a436ae06574ace37ff418b74cb52271903b9647d898623defe9923853b'
export const MARGIN_CODE = '0a33f50b0db1f02737f43064198a34ea0e7c7110405d89f0ee012b3726bf95cb'
/**
 * The exchange's plain pool of Lumens and dollars, 0.1%, with $790,000 on each side (asked 2026-12-31). It's told to
 * them for good. Testnet has none that fits: Blend's price for Lumens there never moves.
 */
export const POCKETS_SELL: Partial<Record<NetworkId, string>> = {
  mainnet: 'CA6PUJLBYKZKUEKLZJMKBZLEKP2OTHANDEOWSFF44FTSYLKQPIICCJBE',
}
/**
 * Long and short on Lumens, 1 and 2 times, with a loan from Blend. `at` makes the small contract that holds one person's
 * trade, `pool` is where it buys and sells. Ours, and nobody can change either.
 */
export const POCKETS: Partial<Record<NetworkId, { at: string; pool: string; coin: string }>> = {
  mainnet: {
    at: 'CDT4377HP4E7CVZHLS5AP7XA65MBLW6IMC3WDG74WUSKNR4FNSZ7AXBA',
    pool: 'CA6PUJLBYKZKUEKLZJMKBZLEKP2OTHANDEOWSFF44FTSYLKQPIICCJBE',
    coin: USDC.mainnet,
  },
}

/** Bringing in an address someone already has. */
export const BRING = {
  /** One set of words opens many addresses. We look at this many. */
  addresses: 10,
  /** Stellar ends every permission after this many blocks at most, so an older one can't work anymore. */
  oldest: 3_110_400,
  /** Stellar's own log of what happened goes back a week. */
  week: 120_000,
} as const

/**
 * Where people borrow on Stellar. A loan can't be paid back once the old key is off, so it has to be found first.
 * Each of `makes` knows the pools it made itself, v2.1 first, then v2 and v1. The listed ones are always asked, and they
 * are Blend's own and the largest. Checked 2026-12-28.
 */
export const LENDING: Record<NetworkId, { makes: readonly string[]; pools: readonly string[] }> = {
  mainnet: {
    makes: [
      'CACUXRNBUFV7BFPKUDLVJFQI6H7EHHNSJPOFJSCWJCYUUYMORM6C63AL',
      'CDSYOAVXFY7SM5S64IZPPPYB4GVGGLMQVFREPSQQEZVIWXX5R23G4QSU',
      'CCZD6ESMOGMPWH2KRO4O7RGTAPGTUPFWFQBELQSS7ZUK63V3TZWETGAG',
    ],
    pools: [
      'CBAKAZUEJBAFA2DCGBRS2WKJT3FNIMJBHTFL76AY7XMAVEINQNNIQWAO',
      'CAJJZSGMMM3PD7N33TAPHGBUGTB43OC73HVIK2L2G6BNGGGYOSSYBXBD',
      'CCCCIQSDILITHMM7PBSLVDT5MISSY7R26MNZXCX4H7J5JQ5FPIYOGYFS',
      'CDVQVKOY2YSXS2IC7KN6MNASSHPAO7UN2UR2ON4OI2SKMFJNVAMDX6DP',
      'CBP7NO6F7FRDHSOFQBT2L2UWYIZ2PU76JKVRYAQTG3KZSQLYAOKIF2WB',
    ],
  },
  testnet: {
    makes: [
      'CBZXXYZKUENGUY3BZMA57Z4IZSV2DFT32NDXIHCGCG76677HPWSJ73PS',
      'CDV6RX4CGPCOKGTBFS52V3LMWQGZN3LCQTXF5RVPOOCG4XVMHXQ4NTF6',
    ],
    pools: [
      'CB3447A446DY3USGWPIDXTNQHF5EX24XDQA2EN6TAZP62JTPBTNOA52Q',
      'CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF',
    ],
  },
}

/** The old key's last act can land for this long after it's signed. Milliseconds, with a little to spare. */
export const LOCK_LIFE = 130_000
/** The same for a yes given in someone's own wallet: they have to find it, read it and unlock it first. */
export const THEIRS = {
  seconds: 600,
  /** The new key's part has to last as long. */
  blocks: 130,
  /** Or longer, when our server asks them for one yes after another and the new key's part was made before the first. */
  ahead: 240,
  /** Milliseconds, with a little to spare. */
  life: 610_000,
  /** Built longer ago than this, it's built again before it's shown to them. */
  fresh: 60_000,
} as const

/** An address opened for another site. */
export const SITES = {
  /** Milliseconds it stays open. It's signed for before it opens, and that takes a while. */
  open: 600_000,
  opens: 30_000,
  /** The most a site's paper may offer Stellar as a fee, in smallest units. Usual ones cost a hundredth of it. */
  dearest: 50_000_000n,
  /** Seconds one can still land after it's signed. The site is the one who sends it. */
  lands: 60,
} as const

/** Renewals waiting at any time. With the first permission they cover more than two years. */
export const RENEWALS = 4
/** What a locked address has agreed to: the renewals, an opening, and a spare for when that one fails. */
export const PAPERS = RENEWALS + 2
/**
 * What making an address quantum-safe sets aside: Stellar's half XLM for each paper it agrees to, and our own spare. Our
 * server puts it down, so it never comes out of anybody's own money.
 */
export const SET_ASIDE = BigInt(PAPERS) * RESERVE.each + RESERVE.change
/** The least a new wallet can be finished with, in smallest units: the address itself, room for dollars, and that. */
export const FINISHES = 3n * RESERVE.each + SET_ASIDE
/** What our server gives a new wallet so that it exists, in smallest units. Anything over it is its owner's own money. */
export const GIFT: Record<NetworkId, bigint> = { testnet: 100_000_000n, mainnet: 60_000_000n }
/** Written with what our server puts down later, so the history can tell it from money for its owner. */
export const DEPOSIT_MEMO = 'stellar deposit'

/** Rows of history asked for at a time. One transaction can hold several operations, so this asks for more. */
export const HISTORY = { rows: 20, operations: 60 } as const

/** Our own server. Set at build time for a local or temporary one. */
export const API = 'https://api.stillmine.xyz'

/** Every place a page of ours may talk to. The website's and the extension's security policies are made from this. */
export const REACHES: readonly string[] = [
  ...new Set(
    Object.values(NETWORKS).flatMap((n) => [
      n.horizon,
      ...n.rpc,
      ...(n.friendbot ? [n.friendbot] : []),
      EXCHANGE[n.id].prices,
    ]),
  ),
  SIGNED_PRICES,
]

/** The website a passkey belongs to. Changing it cuts every wallet off from its key. */
export const PASSKEY_HOME = 'stillmine.xyz'
