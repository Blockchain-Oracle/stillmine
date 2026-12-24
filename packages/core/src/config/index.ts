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
    explorer: 'https://stellar.expert/explorer/public',
  },
  testnet: {
    id: 'testnet',
    name: 'Testnet',
    passphrase: 'Test SDF Network ; September 2015',
    horizon: 'https://horizon-testnet.stellar.org',
    rpc: ['https://soroban-testnet.stellar.org'],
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
