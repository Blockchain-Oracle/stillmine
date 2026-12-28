/**
 * What an address holds, read straight from Stellar's public account service over plain HTTP.
 * Every answer carries the block it was true at, so an older answer can never replace a newer one.
 */
import { type Network, TIME } from '../config/index.ts'
import { reach } from '../reach.ts'

export interface Coin {
  /** "native", or "CODE:ISSUER". */
  id: string
  code: string
  issuer?: string
  /** Exact decimal text, as Stellar gives it. */
  amount: string
}

export interface Account {
  address: string
  /** The block this was true at. */
  block: number
  /** When this device asked, by its own clock. */
  read?: number
  /** The last block Stellar itself told this device about, and when. Our server's numbers are held against it. */
  sure?: { block: number; at: number }
  /** False until someone sends this address its first XLM. */
  opened: boolean
  coins: Coin[]
  /** Whether the address's own old key can still move money. */
  oldKey: boolean
  /** What Stellar holds XLM for: coins added, keys, offers. */
  things: number
  /** XLM promised in offers. Exact decimal text. */
  offered: string
  /** It says money without a memo gets lost there (SEP-29). Exchanges do. */
  memo: boolean
  /** The number of its last transaction, so this answer can be held against another one. */
  sequence?: string
}

export type ReadProblem = 'offline' | 'busy' | 'refused'

export class ReadError extends Error {
  readonly problem: ReadProblem
  constructor(problem: ReadProblem, detail?: string) {
    super(detail ?? problem)
    this.problem = problem
  }
}

interface HorizonAccount {
  sequence: string
  last_modified_ledger: number
  subentry_count: number
  num_sponsoring: number
  num_sponsored: number
  signers: { key: string; weight: number }[]
  balances: {
    asset_type: string
    asset_code?: string
    asset_issuer?: string
    balance: string
    selling_liabilities?: string
  }[]
  data?: Record<string, string>
}

export async function get(url: string, signal?: AbortSignal): Promise<Response> {
  const timer = new AbortController()
  const stop = () => timer.abort()
  const id = setTimeout(stop, TIME.request)
  signal?.addEventListener('abort', stop)
  try {
    return await reach(url, { signal: timer.signal, headers: { accept: 'application/json' } })
  } catch (e) {
    if (signal?.aborted) throw e
    throw new ReadError(timer.signal.aborted ? 'busy' : 'offline', String(e))
  } finally {
    clearTimeout(id)
    signal?.removeEventListener('abort', stop)
  }
}

export async function readAccount(network: Network, address: string, signal?: AbortSignal): Promise<Account> {
  try {
    return await asked(network, address, signal)
  } catch (e) {
    // The account service can be down while Stellar itself is fine. Then the ledger says what's there.
    if (signal?.aborted || !(e instanceof ReadError) || e.problem !== 'busy') throw e
    const { fromLedger } = await import('./ledger.ts')
    const there = await fromLedger(network, address, signal).catch(() => undefined)
    if (!there) throw e
    return there
  }
}

async function asked(network: Network, address: string, signal?: AbortSignal): Promise<Account> {
  const r = await get(`${network.horizon}/accounts/${address}`, signal)
  const block = Number(r.headers.get('latest-ledger') ?? 0)
  if (r.status === 404)
    return { address, block, opened: false, coins: [], oldKey: true, things: 0, offered: '0', memo: false }
  if (r.status === 429 || r.status >= 500) throw new ReadError('busy', `HTTP ${r.status}`)
  if (!r.ok) throw new ReadError('refused', `HTTP ${r.status}`)
  const a = (await r.json()) as HorizonAccount
  const coins = a.balances
    .filter((b) => b.asset_type !== 'liquidity_pool_shares')
    .map((b): Coin => {
      if (b.asset_type === 'native') return { id: 'native', code: 'XLM', amount: b.balance }
      const code = b.asset_code ?? ''
      return { id: `${code}:${b.asset_issuer}`, code, issuer: b.asset_issuer, amount: b.balance }
    })
    .sort((x, y) => Number(y.id === 'native') - Number(x.id === 'native'))
  return {
    address,
    block: block || a.last_modified_ledger,
    opened: true,
    coins,
    oldKey: a.signers.some((s) => s.key === address && s.weight > 0),
    things: a.subentry_count + a.num_sponsoring - a.num_sponsored,
    offered: a.balances.find((b) => b.asset_type === 'native')?.selling_liabilities ?? '0',
    memo: a.data?.['config.memo_required'] === 'MQ==',
    sequence: a.sequence,
  }
}

/** Keeps the newer of two answers, whichever arrived last. */
export function newer<T extends Account>(before: T | undefined, now: T): T {
  return before && before.address === now.address && before.block > now.block ? before : now
}

/** Puts balances read from a finished transaction into what we already know. They're newer than any other answer. */
export function withBalances<T extends Account>(
  a: T,
  balances: { id: string; amount: string }[],
  block: number,
): T {
  if (block < a.block) return a
  const coins = a.coins.map((c) => {
    const found = balances.find((b) => b.id === c.id)
    return found ? { ...c, amount: found.amount } : c
  })
  return { ...a, block, coins }
}
