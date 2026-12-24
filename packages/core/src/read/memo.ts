/** Which kind of memo an exchange gets from everyone else. Its own last payments say so. */
import { type Network, USDC } from '../config/index.ts'
import { get, ReadError } from './index.ts'

const PAGE = 200
/**
 * Four moments, in blocks before its newest payment: then, one day, three days and a week earlier. Specks and a few
 * payments can say anything for a day, for next to nothing. Saying it for days on end isn't cheap at all.
 */
const BEFORE = [17_280, 51_840, 120_960]
/** How many of the four have to say the same. */
const AGREE = 3
/** Different senders. Fewer than this, and it could be a few people's habit, or one thief's. */
const ENOUGH = 10
/** How many of them have to agree. */
const MOST = 0.75
/** Most of what a busy address gets is specks with an advert for a memo. */
const REAL = 1

interface Paid {
  paging_token?: string
  type?: string
  /** A coin of the sender's own making is worth nothing, however much of it they send. */
  asset_type?: string
  asset_code?: string
  asset_issuer?: string
  to?: string
  from?: string
  amount?: string
  transaction?: { memo_type: string; memo?: string }
}

const DOLLARS: readonly string[] = Object.values(USDC)

/** Each sender counts once, so nobody can shout. "more": it says too little to tell. */
export function kindIn(records: Paid[], who: string): 'id' | 'text' | 'more' | undefined {
  const by = new Map<string, 'id' | 'text'>()
  for (const { to, from, amount, transaction: t, ...coin } of records) {
    if (coin.asset_type !== 'native' && !DOLLARS.includes(`${coin.asset_code}:${coin.asset_issuer}`)) continue
    if (to !== who || !from || !t?.memo || !(Number(amount) >= REAL) || by.has(from)) continue
    if (t.memo_type === 'id') by.set(from, 'id')
    // Only digits tell anything: words can't be a number anyway.
    if (t.memo_type === 'text' && /^\d+$/.test(t.memo)) by.set(from, 'text')
  }
  if (by.size < ENOUGH) return 'more'
  const numbers = [...by.values()].filter((k) => k === 'id').length / by.size
  return numbers >= MOST ? 'id' : numbers <= 1 - MOST ? 'text' : undefined
}

/** What most of the moments say. One that says something else changes nothing. */
export const agreed = (kinds: ReturnType<typeof kindIn>[]) =>
  (['id', 'text'] as const).find((k) => kinds.filter((x) => x === k).length >= AGREE)

export async function readMemoKind(
  network: Network,
  who: string,
  signal?: AbortSignal,
): Promise<'id' | 'text' | undefined> {
  const page = async (before?: bigint) => {
    const r = await get(
      `${network.horizon}/accounts/${who}/payments?order=desc&limit=${PAGE}&join=transactions${before ? `&cursor=${before}` : ''}`,
      signal,
    )
    if (r.status === 404) return []
    if (!r.ok)
      throw new ReadError(r.status === 429 || r.status >= 500 ? 'busy' : 'refused', `HTTP ${r.status}`)
    return ((await r.json()) as { _embedded: { records: Paid[] } })._embedded.records
  }
  const first = await page()
  const newest = BigInt(first[0]?.paging_token ?? 0) >> 32n
  const pages = await Promise.all(
    BEFORE.filter((b) => newest > b).map((b) => page((newest - BigInt(b)) << 32n)),
  )
  return agreed([first, ...pages].map((p) => kindIn(p, who)))
}
