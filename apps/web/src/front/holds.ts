/** What our front page and the bounty ask Stellar. Fetched after the first picture, so that one waits for nothing. */
import { NETWORKS, type NetworkId, USDC } from '@stillmine/core/config'
import { get, readAccount } from '@stillmine/core/read'
import { type Bounty, LASTS, PRIZE } from './bounty.ts'

/** The dollars at an address now, and Stellar's block that says so. */
export async function holds(network: NetworkId, address: string) {
  const { coins, block, opened, oldKey } = await readAccount(
    NETWORKS[network],
    address,
    AbortSignal.timeout(12000),
  )
  if (!opened || oldKey) throw new Error('Bounty account not confirmed')
  return { holds: Number(coins.find((c) => c.id === USDC[network])?.amount ?? 0), block }
}

/** The newest things that happened, newest first. */
async function newest<T>(network: NetworkId, what: string, many: number): Promise<T[]> {
  const r = await get(`${NETWORKS[network].horizon}/${what}order=desc&limit=${many}`)
  if (!r.ok) throw new Error(`${r.status}`)
  return ((await r.json()) as { _embedded: { records: T[] } })._embedded.records
}

interface Effect {
  type: string
  created_at: string
  asset_code?: string
  asset_issuer?: string
  sold_asset_code?: string
  sold_asset_issuer?: string
}
/** Whether dollars ever left an address, and when they last did. A crowd of small payments after it can hide the moment. */
export async function went(network: NetworkId, address: string): Promise<{ ever: boolean; at?: number }> {
  const all = await newest<Effect>(network, `accounts/${address}/effects?`, 200)
  // Paid to somebody, or sold on Stellar's exchange.
  const out = all.find(
    (e) =>
      (e.type === 'account_debited' && `${e.asset_code}:${e.asset_issuer}` === USDC[network]) ||
      (e.type === 'trade' && `${e.sold_asset_code}:${e.sold_asset_issuer}` === USDC[network]),
  )
  return out ? { ever: true, at: Date.parse(out.created_at) } : { ever: all.length === 200 }
}

/** Where the bounty stands, now that our server has said its key. */
export async function stands(
  said: Pick<Bounty, 'network' | 'key'> & { opens: number; address: string },
): Promise<Bounty> {
  const { network, address, opens } = said
  const over = opens + LASTS
  // Only display a published bounty key once Stellar confirms it is disabled.
  const { holds: there } = await holds(network, address)
  const is = Date.now() >= over ? 'held' : 'open'
  if (there >= PRIZE) return { ...said, holds: there, is }
  const { ever, at } = await went(network, address)
  // It never had the money, so nothing has opened.
  if (!ever) return { is: 'soon', network }
  // What leaves after the two weeks is us, taking it home.
  return at
    ? { ...said, holds: there, went: at, is: at >= over ? 'held' : 'moved' }
    : { ...said, holds: there, is: 'moved' }
}

interface Trade {
  base_amount: string
  counter_amount: string
}
/** The dollars paid for one XLM on Mainnet just now: the middle of its last trades. One over a few cents isn't a price. */
export async function lumen(): Promise<number | undefined> {
  const [code, issuer] = USDC.mainnet.split(':')
  const sold = await newest<Trade>(
    'mainnet',
    `trades?base_asset_type=native&counter_asset_type=credit_alphanum4&counter_asset_code=${code}&counter_asset_issuer=${issuer}&`,
    50,
  )
  const paid = sold
    .filter((s) => Number(s.counter_amount) >= 1)
    .slice(0, 7)
    .map((s) => Number(s.counter_amount) / Number(s.base_amount))
    .sort((a, b) => a - b)
  return paid[paid.length >> 1]
}

/** Stellar's newest block. */
export async function block(network: NetworkId): Promise<number | undefined> {
  return (await newest<{ sequence: number }>(network, 'ledgers?', 1))[0]?.sequence
}

/** Whether the old key of an address on Testnet is off, now. */
export async function keyOff(address: string, signal: AbortSignal): Promise<boolean> {
  const a = await readAccount(NETWORKS.testnet, address, signal)
  if (!a.opened) throw new Error('Not there')
  return !a.oldKey
}
