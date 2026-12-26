/**
 * Networks that aren't Stellar, for dollars that come from there or go there. In a file of its own, because only those
 * pages need it. Contracts from Circle's own list, 2026-12-26.
 */
import type { KinId, NetworkId, OtherId } from './index.ts'

/** One of Ethereum's family. */
export interface Other {
  id: KinId
  /** What wallets call it. On the test network that's another name than ours. */
  called: string
  /** The number wallets know it by. */
  chain: number
  /** Asked in this order. Every one of them answers a browser, and one of each searches 9,000 blocks at once. */
  rpc: readonly string[]
  /** Its public record. */
  record: string
  /** Circle's dollar there. Six places, where Stellar has seven. */
  usdc: `0x${string}`
  /** What people pay its fees with. */
  fees: string
  /** Circle vouches within seconds, for a little of the money. Elsewhere it takes no longer, and costs nothing. */
  quick?: true
}

/** Circle's contract that takes dollars in on every one of these networks, and its public answers about them. */
export const CIRCLE: Record<NetworkId, { takes: `0x${string}`; says: string }> = {
  mainnet: {
    takes: '0x28b5a0e9C621a5BadaA536219b3a228C8168cf5d',
    says: 'https://iris-api.circle.com',
  },
  testnet: {
    takes: '0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA',
    says: 'https://iris-api-sandbox.circle.com',
  },
}

/** In the order they're shown: where most people have their dollars comes first. */
export const PLACES: Record<NetworkId, readonly Other[]> = {
  mainnet: [
    {
      ...{ id: 'ethereum', called: 'Ethereum', chain: 1, fees: 'ETH', quick: true },
      rpc: ['https://ethereum-rpc.publicnode.com', 'https://eth.drpc.org'],
      record: 'https://etherscan.io',
      usdc: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
    },
    {
      ...{ id: 'base', called: 'Base', chain: 8_453, fees: 'ETH', quick: true },
      rpc: ['https://mainnet.base.org', 'https://base-rpc.publicnode.com'],
      record: 'https://basescan.org',
      usdc: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
    },
    {
      ...{ id: 'arbitrum', called: 'Arbitrum One', chain: 42_161, fees: 'ETH', quick: true },
      rpc: ['https://arb1.arbitrum.io/rpc', 'https://arbitrum-one-rpc.publicnode.com'],
      record: 'https://arbiscan.io',
      usdc: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831',
    },
    {
      ...{ id: 'polygon', called: 'Polygon', chain: 137, fees: 'POL' },
      rpc: ['https://polygon-bor-rpc.publicnode.com', 'https://gateway.tenderly.co/public/polygon'],
      record: 'https://polygonscan.com',
      usdc: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359',
    },
    {
      ...{ id: 'optimism', called: 'OP Mainnet', chain: 10, fees: 'ETH', quick: true },
      rpc: ['https://mainnet.optimism.io', 'https://optimism-rpc.publicnode.com'],
      record: 'https://optimistic.etherscan.io',
      usdc: '0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85',
    },
    {
      ...{ id: 'avalanche', called: 'Avalanche', chain: 43_114, fees: 'AVAX' },
      rpc: ['https://api.avax.network/ext/bc/C/rpc', 'https://avalanche-c-chain-rpc.publicnode.com'],
      record: 'https://snowtrace.io',
      usdc: '0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E',
    },
    {
      ...{ id: 'arc', called: 'Arc', chain: 5_042, fees: 'USDC' },
      rpc: ['https://rpc.mainnet.arc.io'],
      record: 'https://explorer.arc.io',
      usdc: '0x3600000000000000000000000000000000000000',
    },
  ],
  testnet: [
    {
      ...{ id: 'ethereum', called: 'Sepolia', chain: 11_155_111, fees: 'ETH', quick: true },
      rpc: ['https://ethereum-sepolia-rpc.publicnode.com', 'https://sepolia.drpc.org'],
      record: 'https://sepolia.etherscan.io',
      usdc: '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',
    },
    {
      ...{ id: 'base', called: 'Base Sepolia', chain: 84_532, fees: 'ETH', quick: true },
      rpc: ['https://sepolia.base.org', 'https://base-sepolia-rpc.publicnode.com'],
      record: 'https://sepolia.basescan.org',
      usdc: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',
    },
    {
      ...{ id: 'arbitrum', called: 'Arbitrum Sepolia', chain: 421_614, fees: 'ETH', quick: true },
      rpc: ['https://sepolia-rollup.arbitrum.io/rpc', 'https://arbitrum-sepolia-rpc.publicnode.com'],
      record: 'https://sepolia.arbiscan.io',
      usdc: '0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d',
    },
    {
      ...{ id: 'polygon', called: 'Polygon Amoy', chain: 80_002, fees: 'POL' },
      rpc: ['https://polygon-amoy-bor-rpc.publicnode.com'],
      record: 'https://amoy.polygonscan.com',
      usdc: '0x41E94Eb019C0762f9Bfcf9Fb1E58725BfB0e7582',
    },
    {
      ...{ id: 'optimism', called: 'OP Sepolia', chain: 11_155_420, fees: 'ETH', quick: true },
      rpc: ['https://sepolia.optimism.io', 'https://optimism-sepolia-rpc.publicnode.com'],
      record: 'https://sepolia-optimism.etherscan.io',
      usdc: '0x5fd84259d66Cd46123540766Be93DFE6D43130D7',
    },
    {
      ...{ id: 'avalanche', called: 'Avalanche Fuji', chain: 43_113, fees: 'AVAX' },
      rpc: [
        'https://api.avax-test.network/ext/bc/C/rpc',
        'https://avalanche-fuji-c-chain-rpc.publicnode.com',
      ],
      record: 'https://testnet.snowtrace.io',
      usdc: '0x5425890298aed601595a70AB815c96711a31Bc65',
    },
    {
      ...{ id: 'arc', called: 'Arc Testnet', chain: 5_042_002, fees: 'USDC' },
      rpc: ['https://rpc.testnet.arc.io'],
      record: 'https://explorer.testnet.arc.io',
      usdc: '0x3600000000000000000000000000000000000000',
    },
  ],
}

/** Solana. Its addresses, its wallets and its papers are all of another kind. Circle's programs are the same on both. */
export interface Sol extends Pick<Other, 'rpc' | 'fees'> {
  id: 'solana'
  /** What its wallets know this one by: `solana:` and the start of its first block. */
  chain: string
  /** The same, in the words of wallets in a browser. */
  called: string
  usdc: string
}
export const SOLANA: Record<NetworkId, Sol> = {
  mainnet: {
    ...{ id: 'solana', fees: 'SOL' },
    ...{ chain: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp', called: 'solana:mainnet' },
    rpc: ['https://solana-rpc.publicnode.com'],
    usdc: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  },
  testnet: {
    ...{ id: 'solana', fees: 'SOL' },
    ...{ chain: 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1', called: 'solana:devnet' },
    rpc: ['https://api.devnet.solana.com', 'https://solana-devnet.api.onfinality.io/public'],
    usdc: '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU',
  },
}

/** The ones a sentence names, before "and more": where most of Circle's dollars are. */
export const FIRST: readonly OtherId[] = ['ethereum', 'solana', 'base']

export function placeAt(network: NetworkId, id: 'solana'): Sol
export function placeAt(network: NetworkId, id: KinId): Other
export function placeAt(network: NetworkId, id: OtherId): Other | Sol
export function placeAt(network: NetworkId, id: OtherId): Other | Sol {
  const place = id === 'solana' ? SOLANA[network] : PLACES[network].find((o) => o.id === id)
  if (!place) throw new Error(`No such network: ${id}`)
  return place
}

/** Where anyone can look one up. */
export function recordAt(network: NetworkId, id: OtherId, hash: string): string {
  if (id !== 'solana') return `${placeAt(network, id).record}/tx/${hash}`
  return `https://explorer.solana.com/tx/${hash}${network === 'testnet' ? '?cluster=devnet' : ''}`
}

export const ACROSS = {
  /** Milliseconds between two looks at how far it is. Circle answers 35 questions a second for one visitor. */
  look: 2_000,
  /** What a quick one may cost on top of today's price, in hundredths: it can go up while they read. */
  spare: 20n,
  /** The least that's brought in, in Circle's units: less than a dollar costs more to bring than it's worth. */
  least: 1_000_000n,
  /** Fees are asked again when they're older than this. */
  fresh: 15_000,
} as const

/** The hosts these pages talk to, beside the ones every page may. */
export const REACHES_ACROSS: readonly string[] = [
  ...new Set(
    (Object.keys(PLACES) as NetworkId[]).flatMap((n) => [
      CIRCLE[n].says,
      ...[...PLACES[n], SOLANA[n]].flatMap((o) => o.rpc.map((r) => new URL(r).origin)),
    ]),
  ),
]
