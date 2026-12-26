/**
 * A wallet for other networks on somebody's phone, spoken to the way one in a browser is. So the same few lines ask
 * both, and what's sent is written by them and not by a page.
 */
import { isOther, written } from '@stillmine/core/across/address'
import { OtherError, type OtherWallet } from '@stillmine/core/across/bring'
import { in64 } from '@stillmine/core/across/from-solana'
import { fromLetters, isSolana } from '@stillmine/core/across/letters'
import type { SolWallet } from '@stillmine/core/across/standard'
import type { NetworkId, OtherId, Shows } from '@stillmine/core/config'
import { PLACES, SOLANA } from '@stillmine/core/config/others'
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
  solana: { chains: [SOLANA[network].chain], methods: ['solana_signTransaction'], events: [] },
})

/** The networks it can send from, with its first address on each kind of them. */
export function seenOn(network: NetworkId, accounts: string[]): Shows | undefined {
  const all = accounts.flatMap((a): { at: OtherId; address: string }[] => {
    const [kin, chain, address = ''] = a.split(':')
    if (`${kin}:${chain}` === SOLANA[network].chain)
      return isSolana(address) ? [{ at: 'solana', address }] : []
    const place = kin === KIN && PLACES[network].find((p) => String(p.chain) === chain)
    return place && isOther(address) ? [{ at: place.id, address: written(address) }] : []
  })
  const first = (sol: boolean) => all.find((a) => (a.at === 'solana') === sol)?.address
  const shown = all.filter((a) => a.address === first(a.at === 'solana'))
  return shown.length ? Object.fromEntries(shown.map((a) => [a.at, a.address])) : undefined
}

export interface Line {
  /** Every address it shows now, with its network before it. Fails when it has let go. */
  accounts(): string[]
  /** Answered by the wallet itself, as soon as it's open. Nobody sees it. */
  ping(): Promise<unknown>
  /** Asks its owner. */
  ask(chain: string, request: { method: string; params: unknown }): Promise<unknown>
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
      return line.ask(chain, { method, params }).catch(trouble)
    },
  }
}
const trouble = (e: unknown) => {
  throw e instanceof OtherError ? e : new OtherError(troubleOf(e) === 'refused' ? 'no' : 'other', e)
}

/** How long to wait for a wallet to open. Asking wakes some of them, so then it's asked all the same. */
const OPENS = 60_000

/** The same phone, for Solana. It sends back either the whole paper or only its owner's name for it. */
export function signs(network: NetworkId, line: Line, opens = OPENS): SolWallet {
  const { chain } = SOLANA[network]
  return {
    awake: () =>
      new Promise((open) => {
        const late = setTimeout(open, opens)
        line.ping().then(
          () => [clearTimeout(late), open()],
          () => undefined,
        )
      }),
    accounts: () =>
      line.accounts().flatMap((a) => (a.startsWith(`${chain}:`) ? [a.slice(chain.length + 1)] : [])),
    async sign(by, whole) {
      const params = { transaction: in64(whole), pubkey: by }
      const back = (await line.ask(chain, { method: 'solana_signTransaction', params }).catch(trouble)) as {
        signature?: unknown
        transaction?: unknown
      }
      if (typeof back?.transaction === 'string')
        return new Uint8Array(Buffer.from(back.transaction, 'base64'))
      const name = fromLetters(String(back?.signature), 64)
      if (!name) throw new OtherError('other')
      // Whoever pays the fee is the first to sign, and that's the owner here.
      const next = whole.slice()
      next.set(name, 1)
      return next
    },
  }
}
