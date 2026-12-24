/** Every address, limit and time the wallet uses, once, per network. No other file holds one. */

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
    // Goes in when the contracts are on mainnet, after their review.
    factory: '',
    explorer: 'https://stellar.expert/explorer/public',
  },
  testnet: {
    id: 'testnet',
    name: 'Testnet',
    passphrase: 'Test SDF Network ; September 2015',
    horizon: 'https://horizon-testnet.stellar.org',
    rpc: ['https://soroban-testnet.stellar.org'],
    factory: 'CAS4Q4UM24E57YMINYBWNTSNUPNGDCVNAYPIALQAD5JXTYNIIYGWPOF5',
    explorer: 'https://stellar.expert/explorer/testnet',
    friendbot: 'https://friendbot.stellar.org',
  },
}

/** Where a new wallet is made. Mainnet, from the moment our contracts are there. */
export const FIRST_NETWORK: NetworkId = NETWORKS.mainnet.factory ? 'mainnet' : 'testnet'

/** Our own accounts, which open wallets and give test money. Shown by our name, never as a stranger's address. */
export const OURS: readonly string[] = ['GC52CHS62ZHXSZEJOYTVBUKZZI5AG3BNFTDFGNHCODLEMFLQDRAI7K7M']

/** Fingerprints of every guard version we've released. Our server pays for these and no others. */
export const GUARD_CODES: readonly string[] = [
  'e1640c27c26b71e98fb6d722d2f99440eb54eb37e4d724038f1c496df9cddf7c',
]

/** Milliseconds, unless the name says otherwise. The states these belong to are in the flow and read folders. */
export const TIME = {
  /** Stellar closes a block about this often. */
  block: 5_000,
  /** One request to a public service, before it counts as no answer. */
  request: 10_000,
  /** Refresh while a screen is open and the live line is down. */
  refresh: 30_000,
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
  /** "Try again" keeps the action's number, and is offered for this long. */
  retry: 1_800_000,
  /** Making a wallet takes about 15 seconds. Past this, we say it's slow. */
  making: 25_000,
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

/** Circle's own dollar, on both networks. */
export const USDC = {
  mainnet: 'USDC:GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN',
  testnet: 'USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5',
} as const

/** What a new wallet can hold from its first minute. */
export const FIRST_COINS: Record<NetworkId, readonly string[]> = {
  mainnet: ['native', USDC.mainnet],
  testnet: ['native', USDC.testnet],
}

/** Renewals waiting at any time. With the first permission they cover more than two years. */
export const RENEWALS = 4

/** Rows of history asked for at a time. One transaction can hold several operations, so this asks for more. */
export const HISTORY = { rows: 20, operations: 60 } as const

/** Our own server. Set at build time for a local or temporary one. */
export const API = 'https://api.stillmine.xyz'

/** Every place a page of ours may talk to. The website's and the extension's security policies are made from this. */
export const REACHES: readonly string[] = [
  ...new Set(
    Object.values(NETWORKS).flatMap((n) => [n.horizon, ...n.rpc, ...(n.friendbot ? [n.friendbot] : [])]),
  ),
]

/** The website a passkey belongs to. Changing it cuts every wallet off from its key. */
export const PASSKEY_HOME = 'stillmine.xyz'
