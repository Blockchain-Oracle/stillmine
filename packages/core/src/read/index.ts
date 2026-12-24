/**
 * What an address holds, read straight from Stellar's public account service over plain HTTP.
 * Every answer carries the block it was true at, so an older answer can never replace a newer one.
 */
import { type Network, TIME } from '../config/index.ts'

export { keys } from './keys.ts'

/** The right shape for a normal address. The checksum is checked before money moves. */
export const looksLikeAddress = (text: string) => /^G[A-D][A-Z2-7]{54}$/.test(text)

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
  /** False until someone sends this address its first XLM. */
  opened: boolean
  coins: Coin[]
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
  last_modified_ledger: number
  balances: { asset_type: string; asset_code?: string; asset_issuer?: string; balance: string }[]
}

async function get(url: string, signal?: AbortSignal): Promise<Response> {
  const timer = new AbortController()
  const stop = () => timer.abort()
  const id = setTimeout(stop, TIME.request)
  signal?.addEventListener('abort', stop)
  try {
    return await fetch(url, { signal: timer.signal, headers: { accept: 'application/json' } })
  } catch (e) {
    if (signal?.aborted) throw e
    throw new ReadError(timer.signal.aborted ? 'busy' : 'offline', String(e))
  } finally {
    clearTimeout(id)
    signal?.removeEventListener('abort', stop)
  }
}

export async function readAccount(network: Network, address: string, signal?: AbortSignal): Promise<Account> {
  const r = await get(`${network.horizon}/accounts/${address}`, signal)
  const block = Number(r.headers.get('latest-ledger') ?? 0)
  if (r.status === 404) return { address, block, opened: false, coins: [] }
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
  return { address, block: block || a.last_modified_ledger, opened: true, coins }
}

/** Keeps the newer of two answers, whichever arrived last. */
export function newer(before: Account | undefined, now: Account): Account {
  return before && before.address === now.address && before.block > now.block ? before : now
}
