/**
 * An exchange needs a memo, and our payments can't carry one. So the money goes through a one-time address of the
 * person's own, which pays the exchange and closes. In Stellar's public record that's two transactions and four
 * movements. This finds out what became of each such address, so it reads as the one payment it was, on any device.
 */
import { HELPER, type Network } from '../config/index.ts'
import type { Memo } from '../flow/action.ts'
import { toUnits } from '../money.ts'
import { fromBase64 } from '../people/names.ts'
import { get, ReadError } from './index.ts'
import type { Moved, Operation } from './rows.ts'

export interface Story {
  /** Where the money ended. `open`: still at the one-time address. */
  end: 'paid' | 'back' | 'open'
  coin: { id: string; code: string }
  amount: string
  /** The exchange. Missing while nobody has been paid. */
  to?: string
  memo?: Memo
  /** The transaction that ended it. */
  hash?: string
  /** The one that closed the address, usually the same. Whatever comes from there later was sent to it since. */
  closed?: string
  /** The one that filled it. */
  from: string
  at: number
}

export const coinOf = (m: Partial<Moved>) =>
  m.asset_type === 'native'
    ? { id: 'native', code: 'XLM' }
    : { id: `${m.asset_code}:${m.asset_issuer}`, code: m.asset_code ?? '' }

/**
 * The shape only our own calls make: a fixed bit of XLM first, then the money, both to the same address. The first
 * opens the address and pays its way home.
 */
export function filled(
  o: Operation,
  me: string,
): { address: string; money: Moved; number: string } | undefined {
  if (o.type !== 'invoke_host_function') return undefined
  const out = (o.asset_balance_changes ?? []).filter((m) => m.from === me)
  const [first, money, ...more] = out
  if (!first?.to || !money || more.length || money.to !== first.to || first.asset_type !== 'native')
    return undefined
  // Anyone can write a payment of nothing into anyone's record.
  if (toUnits(money.amount) <= 0n) return undefined
  const keeps = money.asset_type === 'native' ? HELPER.xlm : HELPER.coin
  if (toUnits(first.amount) !== keeps) return undefined
  return { address: first.to, money, number: numberIn(o.parameters?.[2]?.value) }
}

/** The payment's own number: the last 16 bytes of what the guard was first given. Reading it needs no library. */
const numberIn = (value = '') =>
  Array.from(atob(value).slice(-16), (c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('')

/** What's certain never changes: once an address is closed, its story is over. */
const told = new Map<string, Story>()
const MOST = 2_000

/** The whole life of a one-time address. Nothing if it isn't one of theirs. */
export async function story(
  network: Network,
  address: string,
  me: string,
  signal?: AbortSignal,
): Promise<Story | undefined> {
  const name = `${network.id} ${address}`
  const known = told.get(name)
  if (known) return known
  const r = await get(
    `${network.horizon}/accounts/${address}/operations?order=asc&limit=50&join=transactions`,
    signal,
  )
  if (r.status === 404) return undefined
  if (!r.ok) throw new ReadError(r.status === 429 || r.status >= 500 ? 'busy' : 'refused', `HTTP ${r.status}`)
  const { _embedded } = (await r.json()) as { _embedded: { records: Operation[] } }
  const found = read(_embedded.records, address, me)
  if (found?.closed) {
    told.set(name, found)
    if (told.size > MOST) told.delete(told.keys().next().value as string)
  }
  return found
}

export function read(every: Operation[], address: string, me: string): Story | undefined {
  // Someone else may have opened the address before us. That changes nothing.
  const n = every.findIndex((o) => filled(o, me)?.address === address)
  const all = every.slice(n)
  const start = all[0]
  const first = start && filled(start, me)
  if (n < 0 || !start || !first) return undefined
  const closing = all.find((o) => o.type === 'account_merge' && o.account === address)
  const base = {
    coin: coinOf(first.money),
    amount: first.money.amount,
    from: start.transaction_hash,
    at: Date.parse(start.created_at),
    ...(closing && { closed: closing.transaction_hash }),
  }
  const whole = (o: Operation) =>
    o.type === 'payment' && o.from === address && toUnits(o.amount ?? '0') >= toUnits(base.amount)
  // Money it can't have been given by us doesn't change what it was for.
  const paid = all.find((o) => whole(o) && o.to !== me && !!o.to)
  if (paid)
    return {
      ...base,
      end: 'paid',
      to: paid.to_muxed ?? paid.to,
      memo: memoOf(paid),
      hash: paid.transaction_hash,
    }
  const home = all.find((o) => whole(o) && o.to === me) ?? closing
  return home ? { ...base, end: 'back', hash: home.transaction_hash } : { ...base, end: 'open' }
}

/** With its kind: some exchanges only read one of them, so paying again has to send the same. */
export const memoOf = (o: Operation): Memo | undefined => {
  const { memo, memo_type: kind } = o.transaction ?? {}
  if (!memo) return undefined
  if (kind === 'id' || kind === 'text') return { kind, value: memo }
  const value = kind === 'hash' && fromBase64(memo)
  return value ? { kind: 'hash', value } : undefined
}

/** What an address brought with it when it was closed into theirs. The operation itself doesn't say. */
const brought = new Map<string, string>()
export async function mergedAmount(network: Network, operation: string, signal?: AbortSignal) {
  const known = brought.get(operation)
  if (known) return known
  const r = await get(`${network.horizon}/operations/${operation}/effects?limit=10`, signal)
  if (!r.ok) throw new ReadError(r.status === 429 || r.status >= 500 ? 'busy' : 'refused', `HTTP ${r.status}`)
  const { records } = ((await r.json()) as { _embedded: { records: { type: string; amount?: string }[] } })
    ._embedded
  const amount = records.find((e) => e.type === 'account_credited')?.amount ?? '0'
  brought.set(operation, amount)
  if (brought.size > MOST) brought.delete(brought.keys().next().value as string)
  return amount
}
