/**
 * Collectibles: things there is one of, each in a collection. Stellar keeps no list of who has what, so this reads
 * its log, and then asks the collection itself. A collection is anyone's code: what it says about itself is only words.
 */
import { scValToNative, xdr } from '@stellar/stellar-sdk'
import type { Item } from '../flow/action.ts'
import type { Tree } from './guard.ts'
import { dryRun, Refused } from './send.ts'
import type { Stellar } from './stellar.ts'
import { address, symbol, u32 } from './value.ts'

const leaf = (contract: string, name: string, args: xdr.ScVal[] = []): Tree => ({
  contract,
  function: name,
  args,
  inside: [],
})
const idValue = (id: string) => xdr.ScVal.fromXdr(id, 'base64')
const idText = (v: xdr.ScVal) => v.toXdr('base64')

/** What a number can be written as. A signed one is an amount, so that's a coin. */
const NUMBERS: readonly string[] = ['scvU32', 'scvU64', 'scvU128', 'scvU256']
export const isItemId = (v: xdr.ScVal) => NUMBERS.includes(v.type)
export const itemNumber = (v: xdr.ScVal) => String(scValToNative(v))
/** Its number, as people read it. */
export const numberIn = (id: string) => itemNumber(idValue(id))
/** Every way the number somebody typed could be written, the usual one first. */
export function idsFor(typed: string): string[] {
  if (!/^\d{1,39}$/.test(typed)) return []
  const n = BigInt(typed)
  const all: xdr.ScVal[] = []
  if (n < 2n ** 32n) all.push(u32(Number(n)))
  if (n < 2n ** 64n) all.push(xdr.ScVal.scvU64(n))
  if (n < 2n ** 128n)
    all.push(xdr.ScVal.scvU128(new xdr.Uint128Parts({ hi: n >> 64n, lo: n & (2n ** 64n - 1n) })))
  return all.map(idText)
}

/** One thing changing hands. No `from`: it was made. */
export interface Handed extends Pick<Item, 'collection' | 'id'> {
  from?: string
  to: string
  hash: string
  block: number
  /** Milliseconds. */
  at: number
}

const isAddress = (v?: xdr.ScVal) => v?.type === 'scvAddress'
const said = (v: xdr.ScVal) => String(scValToNative(v))

/** The number is the event's data, or one field of it, or the last topic. Private coins have fields of their own. */
export function idIn(value: xdr.ScVal, topics: xdr.ScVal[]): xdr.ScVal | undefined {
  if (isItemId(value)) return value
  if (value.type === 'scvMap')
    return value.value?.find((x) => said(x.key) === 'token_id' && isItemId(x.val))?.val
  const last = topics.at(-1)
  return last && isItemId(last) ? last : undefined
}

export function handedIn(e: {
  contractId?: { toString(): string }
  topic: xdr.ScVal[]
  value: xdr.ScVal
  txHash: string
  ledger: number
  ledgerClosedAt: string
}): Handed | undefined {
  const [name, ...rest] = e.topic
  if (!e.contractId || !name) return undefined
  const id = idIn(e.value, rest)
  const people = rest.filter(isAddress).map(said)
  const to = people.at(-1)
  const what = said(name)
  if (!id || !to || (what === 'transfer' && people.length !== 2) || (what !== 'transfer' && what !== 'mint'))
    return undefined
  return {
    collection: e.contractId.toString(),
    id: idText(id),
    // Who asked for it to be made isn't who it came from.
    ...(what === 'transfer' && { from: people[0] as string }),
    to,
    hash: e.txHash,
    block: e.ledger,
    at: Date.parse(e.ledgerClosedAt),
  }
}

/** Everything that came to or left one address. Coins on Stellar's own system have a fourth topic, so they don't match. */
const about = (who: string) => {
  const [me, any] = [address(who).toXdr('base64'), '*']
  const [transfer, mint] = [symbol('transfer').toXdr('base64'), symbol('mint').toXdr('base64')]
  return {
    type: 'contract' as const,
    topics: [
      [transfer, any, me],
      [transfer, me, any],
      [mint, me],
      [mint, any, me],
      [mint, me, any],
    ],
  }
}

/** The most blocks one question covers, and the fewest it's cut down to when a server says that was too much. */
const SPAN = 10_000
const LEAST = 300
const ROWS = 1_000
const AT_ONCE = 3

/**
 * Stellar's log for these addresses, newest blocks first. Public servers refuse wide questions on busy days, so a
 * refused stretch is asked again in halves. `tell` hears each stretch as it's done. Says whether all of it was read.
 */
export async function handed(
  stellar: Stellar,
  p: { who: string[]; from: number; to: number; tell: (found: Handed[], from: number, to: number) => void },
): Promise<boolean> {
  const filters = p.who.map(about)
  const left: [number, number][] = []
  for (let end = p.to; end >= p.from; end -= SPAN) left.push([Math.max(p.from, end - SPAN + 1), end])
  let whole = true
  const read = async (from: number, to: number) => {
    const found: Handed[] = []
    let cursor: string | undefined
    for (;;) {
      const page = await stellar.ask((s) =>
        s.getEvents(
          cursor
            ? { filters, cursor, limit: ROWS }
            : { filters, startLedger: from, endLedger: to + 1, limit: ROWS },
        ),
      )
      for (const e of page.events) {
        const h = e.ledger <= to ? handedIn(e) : undefined
        if (h) found.push(h)
      }
      if (page.events.length < ROWS || (page.events.at(-1)?.ledger ?? to) > to) return found
      cursor = page.cursor
    }
  }
  const worker = async () => {
    for (let next = left.shift(); next; next = left.shift()) {
      const [from, to] = next
      try {
        p.tell(await read(from, to), from, to)
      } catch {
        const half = Math.floor((from + to) / 2)
        if (to - from + 1 > LEAST) left.unshift([half + 1, to], [from, half])
        else whole = false
      }
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, worker))
  return whole
}

/** What a contract answers, or nothing if it refuses. Any address will do as the one who asks: nothing is sent. */
async function asks(stellar: Stellar, payer: string, call: Tree): Promise<unknown> {
  try {
    const { result } = await dryRun(stellar, payer, call)
    return result && scValToNative(result.retval)
  } catch (e) {
    if (e instanceof Refused) return undefined
    throw e
  }
}
const words = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)

export const ownerOf = async (
  stellar: Stellar,
  me: string,
  { collection, id }: Pick<Item, 'collection' | 'id'>,
) => words(await asks(stellar, me, leaf(collection, 'owner_of', [idValue(id)])))
/** Where it says what it's called and looks like. */
export const linkOf = async (
  stellar: Stellar,
  me: string,
  { collection, id }: Pick<Item, 'collection' | 'id'>,
) => words(await asks(stellar, me, leaf(collection, 'token_uri', [idValue(id)])))
export const collectionName = async (stellar: Stellar, me: string, collection: string) =>
  words(await asks(stellar, me, leaf(collection, 'name')))
/** Whether this one may send anything of theirs from the collection. */
export const mayGive = async (stellar: Stellar, owner: string, by: string, collection: string) =>
  (await asks(stellar, owner, leaf(collection, 'is_approved_for_all', [address(owner), address(by)]))) ===
  true

/** Everything of theirs in it, for collections that keep such a list. */
export async function allIn(
  stellar: Stellar,
  /** `as`: the account that asks. Stellar takes no question from a contract, and a guard is one. */
  { owner, as }: { owner: string; as: string },
  collection: string,
  most: number,
): Promise<string[]> {
  const count = Number((await asks(stellar, as, leaf(collection, 'balance', [address(owner)]))) ?? 0)
  const found: string[] = []
  const one = async (i: number) => {
    const call = leaf(collection, 'get_owner_token_id', [address(owner), u32(i)])
    const { result } = await dryRun(stellar, as, call).catch((e) => {
      if (e instanceof Refused) return { result: undefined }
      throw e
    })
    if (result && isItemId(result.retval)) found[i] = idText(result.retval)
  }
  // The collection says how many there are, and it can say anything.
  let next = 0
  const last = Math.min(count, most)
  const worker = async () => {
    while (next < last) await one(next++)
  }
  await Promise.all(Array.from({ length: AT_ONCE }, worker))
  return found.filter(Boolean)
}

/** Lets the guard send this whole collection until a day, or no longer. */
export const allowsAll = (p: { collection: string; owner: string; guard: string; until: number }) =>
  leaf(p.collection, 'approve_for_all', [address(p.owner), address(p.guard), u32(p.until)])

/** The call that hands it over: from the owner's address with their permission, or the guard's own. */
export const gift = (p: { item: Item; guard: string; owner: string; to: string }) =>
  p.item.held === 'guard'
    ? leaf(p.item.collection, 'transfer', [address(p.guard), address(p.to), idValue(p.item.id)])
    : leaf(p.item.collection, 'transfer_from', [
        address(p.guard),
        address(p.owner),
        address(p.to),
        idValue(p.item.id),
      ])
