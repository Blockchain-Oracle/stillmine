/**
 * A wallet for other networks on somebody's phone, spoken to the way one in a browser is. So the same few lines ask
 * both, and what's sent is written by them and not by a page.
 */
import { isOther, written } from '@stillmine/core/across/address'
import { OtherError, type OtherWallet } from '@stillmine/core/across/bring'
import type { NetworkId, OtherId } from '@stillmine/core/config'
import { PLACES } from '@stillmine/core/config/others'
import { troubleOf } from '@stillmine/core/wallet/outside'

/** Ethereum's family, the way WalletConnect writes it. */
const KIN = 'eip155'
/** What a wallet's owner is asked to let us do. They still say yes to every single thing. */
export const askOthers = (network: NetworkId) => ({
  [KIN]: {
    chains: PLACES[network].map((p) => `${KIN}:${p.chain}`),
    methods: ['eth_sendTransaction'],
    events: ['accountsChanged', 'chainChanged'],
  },
})

/** The first address it shows us, and the networks it can send from with that one. */
export function seenOn(network: NetworkId, accounts: string[]) {
  const all = accounts.flatMap((a) => {
    const [kin, chain, address = ''] = a.split(':')
    const place = kin === KIN && PLACES[network].find((p) => String(p.chain) === chain)
    return place && isOther(address) ? [{ at: place.id, address: written(address) }] : []
  })
  const address = all[0]?.address
  const places = all.filter((a) => a.address === address).map((a): OtherId => a.at)
  return address ? { address, places } : undefined
}

export interface Line {
  /** Every address it shows now, with its network before it. Fails when it has let go. */
  accounts(): string[]
  /** Asks its owner. */
  ask(chain: string, request: { method: string; params: unknown[] }): Promise<unknown>
}
export function speaks(line: Line): OtherWallet {
  let on = 0
  return {
    async request({ method, params = [] }) {
      if (method === 'eth_chainId') return on
      // Each question says which network it's for, so there's nothing to switch over there.
      if (method === 'wallet_switchEthereumChain') {
        on = Number((params[0] as { chainId: string }).chainId)
        return null
      }
      const chain = `${KIN}:${on}`
      if (method === 'eth_accounts')
        return line.accounts().flatMap((a) => (a.startsWith(`${chain}:`) ? [a.slice(chain.length + 1)] : []))
      if (method !== 'eth_sendTransaction') throw new Error(`Never asked for: ${method}`)
      try {
        return await line.ask(chain, { method, params })
      } catch (e) {
        throw e instanceof OtherError ? e : new OtherError(troubleOf(e) === 'refused' ? 'no' : 'other', e)
      }
    },
  }
}
