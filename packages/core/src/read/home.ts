/**
 * Everything Home shows, in one answer. Our server runs this and keeps the answer for a moment, so a wallet asks once.
 * If our server is down, the wallet runs the same code itself.
 */
import { HISTORY, LEND, MARKET, type Network, USDC, VAULTS } from '../config/index.ts'
import { behindLink, mergedAmount, story } from './helpers.ts'
import { type Account, get, ReadError, readAccount } from './index.ts'
import type { KnownAddress } from './known.ts'
import { type Price, readPrices } from './price.ts'
import { type Aside, byTransaction, type Operation, type Row, rowsFrom, toAsk } from './rows.ts'

export type { Price } from './price.ts'
export interface History {
  rows: Row[]
  /** Where the next, older page starts. Missing when this was the last one. */
  more?: string
  /** Saved from before: the newest couldn't be read. */
  behind?: boolean
  /** Everyone in it that the public lists know, by address. */
  names?: Record<string, KnownAddress>
}
/** Money at a one-time address that has done its work: a refund, or what a speck kept there. */
export interface Leftover {
  helper: string
  /** The payment it was for. The passkey makes its key again from this. */
  number: string
  coin: string
  /** Smallest units. */
  xlm: string
}
export interface Home extends Account {
  /** By coin id. A coin nobody trades has none. */
  prices: Record<string, Price>
  /** Stellar itself is slow or down, in a sentence. Only our server can tell. */
  trouble?: string
  /** Only our server remembers every address to look at. */
  leftovers?: Leftover[]
  /** Missing when only the history couldn't be read. That never hides the balance. */
  history?: History
}

export async function readHistory(
  network: Network,
  address: string,
  before?: string,
  signal?: AbortSignal,
): Promise<History> {
  let page = await onePage(network, address, before, signal)
  // Anyone can fill a page with payments of nothing. They're no lines, so the money is a page further on.
  for (let more = 0; more < EMPTY && !page.rows.length && page.more; more++)
    page = await onePage(network, address, page.more, signal)
  return page
}
/** Pages with nothing to show that are read past at once. */
const EMPTY = 5
async function onePage(
  network: Network,
  address: string,
  before?: string,
  signal?: AbortSignal,
): Promise<History> {
  const from = before ? `&cursor=${before}` : ''
  const r = await get(
    `${network.horizon}/accounts/${address}/operations?order=desc&limit=${HISTORY.operations}&join=transactions${from}`,
    signal,
  )
  if (r.status === 404) return { rows: [] }
  if (!r.ok) throw new ReadError(r.status === 429 || r.status >= 500 ? 'busy' : 'refused', `HTTP ${r.status}`)
  const { _embedded } = (await r.json()) as { _embedded: { records: Operation[] } }
  const operations = _embedded.records
  const full = operations.length === HISTORY.operations
  const aside = await asked(network, operations, address, signal)
  const all = byTransaction(operations)
  // The last transaction may go on into the next page, so it's left for that page to tell whole.
  const whole = full && all.length > 1 ? all.slice(0, -1) : all
  const rows: Row[] = []
  let told = 0
  while (told < whole.length && rows.length < HISTORY.rows)
    rows.push(...rowsFrom(whole[told++] ?? [], address, aside))
  const more = full || told < all.length ? whole[told - 1]?.at(-1)?.paging_token : undefined
  return { rows, ...(more && { more }) }
}

/** Fails if one can't be asked: a payment shown wrong is worse than a page that says it's old. */
async function asked(network: Network, all: Operation[], me: string, signal?: AbortSignal): Promise<Aside> {
  const { addresses, links, closed } = toAsk(all, me)
  const over = new Set(closed.map((o) => o.account))
  const found = await Promise.all(
    addresses.map(async (a) => [a, await story(network, a, me, signal, over.has(a))] as const),
  )
  const stories = new Map(found.flatMap(([a, s]) => (s ? [[a, s] as const] : [])))
  const others = closed.filter((o) => {
    const s = stories.get(o.account ?? '')
    return !s || (s.closed && s.closed !== o.transaction_hash)
  })
  const merged = await Promise.all(
    others.map(async (o) => [o.id, await mergedAmount(network, o.id, signal)] as const),
  )
  // Only for who it's from. The money is right without it, and strangers can write what these are found by.
  const taken = await Promise.all(
    links.map(async (a) => [a, await behindLink(network, a, signal).catch(() => undefined)] as const),
  )
  return {
    stories,
    links: new Map(taken.flatMap(([a, s]) => (s && s.by !== me ? [[a, s] as const] : []))),
    merged: new Map(merged),
  }
}

/**
 * What's there and what it's worth, without the history. Stellar takes a second for this and up to five for the history,
 * and the money is what people open a wallet to see.
 *
 * `listed`: whether big wallets list a coin. A maker can trade a coin with themselves until it looks dear and then give
 * some away, so one that nobody lists has no price here. Only our server has the lists.
 *
 * `ask`: who knows the prices. Our server asks for everyone at once, so it has its own way.
 */
export async function readMoney(
  network: Network,
  address: string,
  signal?: AbortSignal,
  listed = (coin: string) => coin in MARKET.same,
  ask: typeof readPrices = readPrices,
): Promise<Home> {
  // Nearly everyone holds these, so they're on their way before we know. What's lent has a price too, with none left here.
  const lent = [
    ...Object.keys(LEND[network.id].coins),
    ...Object.values(VAULTS[network.id] ?? {}).map((v) => v.coin),
  ]
  const known = [...new Set(['native', USDC[network.id], ...lent])]
  const usual = ask(network.id, known, signal)
  const account = await readAccount(network, address, signal)
  const others = account.coins.filter((c) => Number(c.amount) > 0 && listed(c.id)).map((c) => c.id)
  const prices = { ...(await usual), ...(await ask(network.id, others, signal)) }
  return { ...account, prices }
}

/** `money`: already asked for, by whoever shows it first. */
export async function readHome(
  network: Network,
  address: string,
  signal?: AbortSignal,
  money = readMoney(network, address, signal),
): Promise<Home> {
  const [now, history] = await Promise.all([
    money,
    readHistory(network, address, undefined, signal).catch(() => undefined),
  ])
  return { ...now, history }
}
