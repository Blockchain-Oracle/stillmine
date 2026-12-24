/**
 * Everything Home shows, in one answer. Our server runs this and keeps the answer for a moment, so a wallet asks once.
 * If our server is down, the wallet runs the same code itself.
 */
import { HISTORY, NETWORKS, type Network, USDC } from '../config/index.ts'
import { type Account, get, ReadError, readAccount } from './index.ts'
import { type Operation, type Row, rowsFrom } from './rows.ts'

/** In dollars. `day` is the change over a day, as a part of one. */
export interface Price {
  usd: number
  day: number
}
export interface History {
  rows: Row[]
  /** Where the next, older page starts. Missing when this was the last one. */
  more?: string
  /** Saved from before: the newest couldn't be read. */
  behind?: boolean
}
export interface Home extends Account {
  /** By coin id. A coin nobody trades has none. */
  prices: Record<string, Price>
  /** Missing when only the history couldn't be read. That never hides the balance. */
  history?: History
}

export async function readHistory(
  network: Network,
  address: string,
  before?: string,
  signal?: AbortSignal,
): Promise<History> {
  const from = before ? `&cursor=${before}` : ''
  const r = await get(
    `${network.horizon}/accounts/${address}/operations?order=desc&limit=${HISTORY.operations}${from}`,
    signal,
  )
  if (r.status === 404) return { rows: [] }
  if (!r.ok) throw new ReadError(r.status === 429 || r.status >= 500 ? 'busy' : 'refused', `HTTP ${r.status}`)
  const { _embedded } = (await r.json()) as { _embedded: { records: Operation[] } }
  const operations = _embedded.records
  const full = operations.length === HISTORY.operations
  const rows = rowsFrom(operations, address)
  // The last transaction may go on into the next page, so it's left for that page to tell whole.
  const last = full && rows.length > 1 ? rows.pop() : undefined
  const shown = rows.slice(0, HISTORY.rows)
  const end = shown.at(-1)
  if (!last && shown.length === rows.length) return { rows: shown }
  const oldest = operations.filter((o) => o.transaction_hash === end?.hash).at(-1)
  return { rows: shown, more: oldest?.paging_token }
}

/** What people paid for it on Stellar's own mainnet market in the last hours. */
export async function readPrice(coin: string, signal?: AbortSignal): Promise<Price | undefined> {
  if (coin === USDC.mainnet) return { usd: 1, day: 0 }
  if (coin !== 'native') return undefined
  const [code, issuer] = USDC.mainnet.split(':')
  const r = await get(
    `${NETWORKS.mainnet.horizon}/trade_aggregations?base_asset_type=native&counter_asset_type=credit_alphanum4&counter_asset_code=${code}&counter_asset_issuer=${issuer}&resolution=3600000&order=desc&limit=25`,
    signal,
  )
  if (!r.ok) return undefined
  const { _embedded } = (await r.json()) as { _embedded: { records: { close: string }[] } }
  const usd = Number(_embedded.records[0]?.close)
  const then = Number(_embedded.records.at(-1)?.close)
  return usd > 0 ? { usd, day: then > 0 ? usd / then - 1 : 0 } : undefined
}

/** Test money borrows the real coin's price, and every screen says it's a test network. */
export async function readPrices(network: Network, signal?: AbortSignal): Promise<Record<string, Price>> {
  const [xlm, usdc] = await Promise.all([
    readPrice('native', signal).catch(() => undefined),
    readPrice(USDC.mainnet, signal),
  ])
  return { ...(xlm && { native: xlm }), ...(usdc && { [USDC[network.id]]: usdc }) }
}

export async function readHome(network: Network, address: string, signal?: AbortSignal): Promise<Home> {
  const [account, history, prices] = await Promise.all([
    readAccount(network, address, signal),
    readHistory(network, address, undefined, signal).catch(() => undefined),
    readPrices(network, signal),
  ])
  return { ...account, prices, history }
}
