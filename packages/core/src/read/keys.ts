import type { NetworkId } from '../config/index.ts'

/** One name for every saved answer: network, address, thing. Nothing is ever shared between networks. */
export const keys = {
  account: (network: NetworkId, address: string) => [network, address, 'account'] as const,
}
