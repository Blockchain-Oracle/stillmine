/** Turns Stellar's public history into rows a person understands. */

export interface Row {
  /** Where it stands in the history. */
  id: string
  /** Its public record. Our own running actions meet their public row by this. */
  hash: string
  at: number
  kind:
    | 'sent'
    | 'received'
    | 'opened'
    | 'protected'
    | 'coin-added'
    | 'security'
    /** Someone was given a permission to take a coin, or lost it. */
    | 'allowed'
    | 'ended'
    /** An offer on Stellar's own market, placed or changed, or taken away. */
    | 'offer'
    | 'offer-ended'
    | 'swapped'
    /** Money that was waiting for this address. */
    | 'picked-up'
    | 'pool'
    | 'app'
  coin?: { id: string; code: string }
  /** Exact decimal text. */
  amount?: string
  /** The other side. */
  who?: string
}

interface Moved {
  asset_type: string
  asset_code?: string
  asset_issuer?: string
  from?: string
  to?: string
  amount: string
}
export interface Operation extends Partial<Moved> {
  id: string
  paging_token: string
  type: string
  created_at: string
  transaction_hash: string
  account?: string
  funder?: string
  starting_balance?: string
  master_key_weight?: number
  asset_balance_changes?: Moved[]
  /** What a contract was called with, in Stellar's own bytes: the contract, the function, then its arguments. */
  parameters?: { value: string }[]
}

const coinOf = (m: Partial<Moved>) =>
  m.asset_type === 'native'
    ? { id: 'native', code: 'XLM' }
    : { id: `${m.asset_code}:${m.asset_issuer}`, code: m.asset_code ?? '' }

type Part = Pick<Row, 'kind' | 'coin' | 'amount' | 'who'>

function moved(m: Partial<Moved>, me: string): Part | undefined {
  if (m.from === m.to || (m.from !== me && m.to !== me)) return undefined
  const out = m.from === me
  return { kind: out ? 'sent' : 'received', coin: coinOf(m), amount: m.amount, who: out ? m.to : m.from }
}

/** The word "approve" and the number zero, the way Stellar writes them. Reading them needs no library. */
const APPROVE = 'AAAADwAAAAdhcHByb3ZlAA=='
const ZERO = 'AAAACgAAAAAAAAAAAAAAAAAAAAA='

function parts(o: Operation, me: string): Part[] {
  if (o.type === 'create_account') {
    const coin = { id: 'native', code: 'XLM' }
    return o.account === me
      ? [{ kind: 'opened', coin, amount: o.starting_balance, who: o.funder }]
      : [{ kind: 'sent', coin, amount: o.starting_balance, who: o.account }]
  }
  if (o.type === 'invoke_host_function') {
    const found = (o.asset_balance_changes ?? []).flatMap((m) => moved(m, me) ?? [])
    if (found.length) return found
    const [, name, , , amount] = o.parameters ?? []
    if (name?.value !== APPROVE) return [{ kind: 'app' }]
    return [{ kind: amount?.value === ZERO ? 'ended' : 'allowed' }]
  }
  if (o.type === 'set_options') return [{ kind: o.master_key_weight === 0 ? 'protected' : 'security' }]
  if (o.type === 'change_trust') return [{ kind: 'coin-added', coin: coinOf(o) }]
  if (/^manage_(sell|buy)_offer$/.test(o.type)) return [{ kind: Number(o.amount) ? 'offer' : 'offer-ended' }]
  if (o.type === 'claim_claimable_balance') return [{ kind: 'picked-up' }]
  if (o.type.startsWith('liquidity_pool_')) return [{ kind: 'pool' }]
  if (o.type.startsWith('path_payment_') && o.from === me && o.to === me)
    return [{ kind: 'swapped', coin: coinOf(o), amount: o.amount }]
  const m = moved(o, me)
  return [m ?? { kind: 'app' }]
}

/** What a transaction with several steps was for. The first one found names the row. */
const SAYS_MOST: Row['kind'][] = [
  'protected',
  'sent',
  'received',
  'opened',
  'coin-added',
  'security',
  'swapped',
  'ended',
  'allowed',
  'picked-up',
  'pool',
  'offer-ended',
  'offer',
  'app',
]

/** Newest first, as Stellar gives them. One row per transaction, or one per coin that moved in it. */
export function rowsFrom(operations: Operation[], me: string): Row[] {
  const byHash = new Map<string, Operation[]>()
  for (const o of operations) byHash.set(o.transaction_hash, [...(byHash.get(o.transaction_hash) ?? []), o])
  return [...byHash.values()].flatMap((list) => {
    const first = list[0] as Operation
    const all = list.flatMap((o) => parts(o, me))
    const kind = SAYS_MOST.find((k) => all.some((p) => p.kind === k))
    const base = { hash: first.transaction_hash, at: Date.parse(first.created_at) }
    const rows = kind === 'sent' || kind === 'received' ? all.filter((p) => p.amount) : []
    return (rows.length ? rows : all.filter((p) => p.kind === kind).slice(0, 1)).map((p, n) => ({
      ...p,
      ...base,
      id: n ? `${first.paging_token}-${n}` : first.paging_token,
    }))
  })
}
