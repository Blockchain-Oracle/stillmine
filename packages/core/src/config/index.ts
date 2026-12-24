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

/** Milliseconds, unless the name says otherwise. The states these belong to are in the flow and read folders. */
export const TIME = {
  /** Stellar closes a block about this often. */
  block: 5_000,
  /** One request to a public service, before it counts as no answer. */
  request: 10_000,
  /** Refresh while a screen is open and the live line is down. */
  refresh: 30_000,
  /** A balance older than this says when it was read. */
  old: 60_000,
} as const

/** Stellar's own clock: blocks, one about every five seconds. */
export const BLOCKS = {
  /** An approval can be used for this long, then never again. */
  approval: 24,
  /** An action's number works this long after it was made. The guard enforces it. */
  number: 8_640,
  /** Permission for the guard to move coins: 173 days. Stellar's most is 180. */
  lease: 3_000_000,
  /** Days between one waiting renewal and the next: 160. */
  renewal: 2_764_800,
} as const

/** Renewals waiting at any time. With the first permission they cover more than two years. */
export const RENEWALS = 4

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
