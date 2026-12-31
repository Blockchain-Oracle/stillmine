/**
 * An exchange needs a memo, and our payments can't carry one. So the money goes through a one-time address of the
 * person's own, which pays the exchange and closes. In Stellar's public record that's two transactions and four
 * movements. This finds out what became of each such address, so it reads as the one payment it was, on any device. Money
 * sent by link waits at one too, and whoever takes it finds out the same way who sent it.
 */
import { atMinute, HELPER, LINK, type Network } from '../config/index.ts'
import type { Memo } from '../flow/action.ts'
import { toUnits } from '../money.ts'
import { fromBase64 } from '../people/names.ts'
import { get, ReadError, readAccount } from './index.ts'
import type { Moved, Operation } from './rows.ts'

export interface Story {
  /** Where the money ended. `open`: still at the one-time address. */
  end: 'paid' | 'back' | 'open'
  coin: { id: string; code: string }
  amount: string
  /** Whose money it was. */
  by: string
  /** Sent by link, and when it goes back. */
  link?: number
  /** Who was paid. Missing while nobody has been, and when what took it was no payment. */
  to?: string
  memo?: Memo
  /** The transaction that ended it. */
  hash?: string
  /** The one that closed the address, usually the same. Whatever comes from there later was sent to it since. */
  closed?: string
  /** The one that filled it. */
  from: string
  at: number
  /** When it ended. */
  over?: number
}

export const coinOf = (m: Partial<Moved>) =>
  m.asset_type === 'native'
    ? { id: 'native', code: 'XLM' }
    : { id: `${m.asset_code}:${m.asset_issuer}`, code: m.asset_code ?? '' }

/**
 * The shape only our own calls make: a fixed bit of XLM first, then the money, both to the same address. The first
 * opens the address and pays its way home. By link, the minute it goes back is on top of that bit. `me`: only theirs.
 */
export function filled(
  o: Operation,
  me?: string,
): { address: string; money: Moved; number: string; by: string; link?: number } | undefined {
  if (o.type !== 'invoke_host_function') return undefined
  const by = me ?? o.asset_balance_changes?.[0]?.from
  const out = (o.asset_balance_changes ?? []).filter((m) => !!by && m.from === by)
  const [first, money, ...more] = out
  if (!by || !first?.to || !money || more.length || money.to !== first.to || first.asset_type !== 'native')
    return undefined
  // Anyone can write a payment of nothing into anyone's record.
  if (toUnits(money.amount) <= 0n) return undefined
  const extra = toUnits(first.amount) - (money.asset_type === 'native' ? HELPER.xlm : HELPER.coin)
  if (extra < 0n || extra >= BigInt(LINK.most)) return undefined
  return {
    ...{ address: first.to, money, number: numberIn(o.parameters?.[2]?.value), by },
    ...(extra && { link: atMinute(Number(extra)) }),
  }
}

/** The payment's own number: the last 16 bytes of what the guard was first given. Reading it needs no library. */
const numberIn = (value = '') =>
  Array.from(atob(value).slice(-16), (c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('')

/** What's certain never changes: once an address is closed, its story is over. */
const told = new Map<string, Story>()
const MOST = 2_000
const [PAGE, PAGES] = [200, 5]

/** Addresses whose life is over, or that paid somebody, and that never were one of these. Anyone can make many of them. */
const strangers = new Set<string>()
/** Whose money it was, for whoever was paid from there. */
export const behindLink = (network: Network, address: string, signal?: AbortSignal) =>
  whole(network, address, true, signal)
/** The same for several, for one wallet. Only for who it's from: the money is right without it, so nothing fails here. */
export async function behindLinks(network: Network, all: string[], me: string, signal?: AbortSignal) {
  const found = await Promise.all(
    all.map(async (a) => [a, await behindLink(network, a, signal).catch(() => undefined)] as const),
  )
  return new Map(found.flatMap(([a, s]) => (s && s.by !== me ? [[a, s] as const] : [])))
}

/**
 * The whole life of a one-time address. Nothing if it isn't one. `me`: nothing either if it was somebody else's.
 * `over`: it's closed, so what it was can't change any more.
 */
export async function story(
  network: Network,
  address: string,
  me?: string,
  signal?: AbortSignal,
  over = false,
): Promise<Story | undefined> {
  const s = await whole(network, address, over, signal)
  return s && (!me || s.by === me) ? s : undefined
}
/**
 * Undefined: it isn't one, or nobody has seen it yet. `sure`: a no is remembered. Otherwise it may only be early:
 * somebody else can open an address just before our own payment fills it.
 */
async function whole(
  network: Network,
  address: string,
  sure: boolean,
  signal?: AbortSignal,
): Promise<Story | undefined> {
  const name = `${network.id} ${address}`
  const known = told.get(name)
  if (known) return known
  if (strangers.has(name)) return undefined
  const all: Operation[] = []
  let found: Story | undefined
  const ask = async (order: string) => {
    const r = await get(
      `${network.horizon}/accounts/${address}/operations?order=${order}&limit=${PAGE}&join=transactions`,
      signal,
    )
    if (r.status === 404) return undefined
    if (!r.ok)
      throw new ReadError(r.status === 429 || r.status >= 500 ? 'busy' : 'refused', `HTTP ${r.status}`)
    return ((await r.json()) as { _embedded: { records: Operation[] } })._embedded.records
  }
  // Anyone can send specks to an open address, so its end may be a few pages on.
  for (let page = 0; page < PAGES; page++) {
    const more = await ask(all.length ? `asc&cursor=${all.at(-1)?.paging_token}` : 'asc')
    if (!more) return undefined
    all.push(...more)
    found = read(all, address)
    // It's filled as soon as it opens, so one that isn't by now was never one of these.
    if (!found && all.length) {
      if (sure) strangers.add(name)
      if (strangers.size > MOST) strangers.delete(strangers.keys().next().value as string)
      return undefined
    }
    if (found?.closed || more.length < PAGE) break
    if (page < PAGES - 1) continue
    // Further on than that. Nothing can be sent to an address that's gone, so how it ended is the last thing there is.
    const last = (await ask('desc'))?.reverse() ?? []
    const known = new Set(all.map((o) => o.id))
    found = read([...all, ...last.filter((o) => !known.has(o.id))], address)
    // Between those two ends nobody looked. Whoever has a link can fill that with specks, and hide the taking in it.
    if (found?.link && found.end === 'open' && !(await holds(network, address, found, signal)))
      found = { ...found, end: 'paid' }
  }
  if (found?.closed) {
    told.set(name, found)
    if (told.size > MOST) told.delete(told.keys().next().value as string)
  }
  return found
}

/** Whether the money is still there. */
async function holds(network: Network, address: string, { coin, amount }: Story, signal?: AbortSignal) {
  const { coins } = await readAccount(network, address, signal)
  return toUnits(coins.find((c) => c.id === coin.id)?.amount ?? '0') >= toUnits(amount)
}

/** Money that isn't handed to anybody: put aside for somebody, sold, or put in a pool. */
const ELSEWHERE = /^(create_claimable_balance|manage_|create_passive_|path_payment_|liquidity_pool_)/
/** What a call took from there. Stellar lets anyone move nothing from anyone, so a payment of nothing isn't one. */
const takenFrom = (o: Operation, address: string) =>
  (o.asset_balance_changes ?? []).filter((m) => m.from === address && toUnits(m.amount) > 0n)
/** Something of its own went anywhere but to its owner, whichever way. */
const leaves = (o: Operation, address: string, by: string) =>
  (o.from === address && !!o.to && o.to !== by && o.to !== address) ||
  (o.type === 'create_account' && o.funder === address) ||
  (o.type === 'account_merge' && o.account === address && o.into !== by) ||
  (o.type === 'clawback' && o.from === address) ||
  (ELSEWHERE.test(o.type) && o.source_account === address) ||
  takenFrom(o, address).some((m) => m.to !== by)

/** The step with which all of it was with its owner again. Closing the address there isn't that: it may be empty. */
function returned(
  all: Operation[],
  address: string,
  by: string,
  { asset, amount }: { asset: string; amount: string },
) {
  let left = toUnits(amount)
  return all.find((o) => {
    for (const m of [o, ...(o.asset_balance_changes ?? [])])
      if (m.from === address && m.to === by && m.asset_type && coinOf(m).id === asset)
        left -= toUnits(m.amount ?? '0')
    return left <= 0n
  })
}

export function read(every: Operation[], address: string): Story | undefined {
  // Someone else may have opened the address before us. That changes nothing.
  const n = every.findIndex((o) => filled(o)?.address === address)
  const all = every.slice(n)
  const start = all[0]
  const first = start && filled(start)
  if (n < 0 || !start || !first) return undefined
  const { by } = first
  const closing = all.find((o) => o.type === 'account_merge' && o.account === address)
  const base = {
    ...{ by, coin: coinOf(first.money), amount: first.money.amount },
    ...{ from: start.transaction_hash, at: Date.parse(start.created_at) },
    ...(first.link && { link: first.link }),
    ...(closing && { closed: closing.transaction_hash }),
  }
  const itAll = (o: Operation) =>
    o.type === 'payment' && o.from === address && toUnits(o.amount ?? '0') >= toUnits(base.amount)
  // Whoever has a link has its key, and any program can use it. So it only came back if all of it did, and otherwise the
  // first thing that left for anywhere else is the taking. A coin can't still be there when its address is gone.
  const cameBack = first.link && returned(all, address, by, { asset: base.coin.id, amount: base.amount })
  const took = all.find((o) => leaves(o, address, by)) ?? (base.coin.id === 'native' ? undefined : closing)
  // Money it can't have been given by us doesn't change what it was for.
  const paid = first.link ? (cameBack ? undefined : took) : all.find((o) => itAll(o) && o.to !== by && !!o.to)
  if (paid) {
    const to = [
      ...[paid.to_muxed, paid.to, paid.into, paid.account],
      ...takenFrom(paid, address).map((m) => m.to),
    ].find((x) => x && x !== address && x !== by)
    return {
      ...base,
      end: 'paid',
      ...(to && { to }),
      memo: memoOf(paid),
      hash: paid.transaction_hash,
      over: Date.parse(paid.created_at),
    }
  }
  const home = cameBack || (all.find((o) => itAll(o) && o.to === by) ?? closing)
  return home
    ? { ...base, end: 'back', hash: home.transaction_hash, over: Date.parse(home.created_at) }
    : { ...base, end: 'open' }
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
  const name = `${network.id} ${operation}`
  const known = brought.get(name)
  if (known) return known
  const r = await get(`${network.horizon}/operations/${operation}/effects?limit=10`, signal)
  if (!r.ok) throw new ReadError(r.status === 429 || r.status >= 500 ? 'busy' : 'refused', `HTTP ${r.status}`)
  const { records } = ((await r.json()) as { _embedded: { records: { type: string; amount?: string }[] } })
    ._embedded
  const amount = records.find((e) => e.type === 'account_credited')?.amount ?? '0'
  brought.set(name, amount)
  if (brought.size > MOST) brought.delete(brought.keys().next().value as string)
  return amount
}
