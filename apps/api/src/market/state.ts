/**
 * Who holds a coin, from Stellar's own files. It publishes everything everybody has, for free, in files of up to a few
 * gigabytes. They're read as they come in and never kept. The newest file comes first, so whatever was met already is
 * the newer truth about it.
 */
import { createGunzip } from 'node:zlib'
import { type Asset, StrKey } from '@stellar/stellar-sdk'

const HISTORY = 'https://history.stellar.org/prd/core-live/core_live_001'
/** The kinds of entry in Stellar's files, and what may have happened to one. */
const [ACCOUNT, TRUSTLINE, POOL, DATA] = [0, 1, 5, 6]
const [META, DEAD] = [-1, 1]
const [COIN4, COIN12] = [1, 2]
/** How the start of a contract's own balance of a coin looks: a list of two, the word "Balance" and an address. */
const [LIST, WORD, ADDRESS, MAP, BIG] = [16, 15, 18, 17, 10]
const BALANCE = Buffer.from('Balance\0')
const AMOUNT = Buffer.from('amount\0\0')

/** The files, newest first. */
export async function buckets(get: typeof fetch = fetch): Promise<string[]> {
  const r = await get(`${HISTORY}/.well-known/stellar-history.json`)
  if (!r.ok) throw new Error(`Stellar's files: ${r.status}`)
  const { currentBuckets } = (await r.json()) as { currentBuckets: { curr: string; snap: string }[] }
  return currentBuckets.flatMap(({ curr, snap }) => [curr, snap]).filter((h) => /[1-9a-f]/.test(h))
}

/** Every entry of one file, as the bytes they are. */
export async function* entries(hash: string, get: typeof fetch = fetch): AsyncGenerator<Buffer> {
  const parts = [hash.slice(0, 2), hash.slice(2, 4), hash.slice(4, 6)].join('/')
  const r = await get(`${HISTORY}/bucket/${parts}/bucket-${hash}.xdr.gz`)
  if (!r.ok || !r.body) throw new Error(`Stellar's files: ${r.status}`)
  const open = createGunzip({ chunkSize: 1 << 20 })
  const fed = (async () => {
    for await (const part of r.body as unknown as AsyncIterable<Uint8Array>)
      if (!open.write(part)) await new Promise((go) => open.once('drain', go))
    open.end()
  })().catch((e) => void open.destroy(e as Error))
  let left: Buffer = Buffer.alloc(0)
  for await (const part of open as AsyncIterable<Buffer>) {
    const all = left.length ? Buffer.concat([left, part]) : part
    let at = 0
    while (at + 4 <= all.length) {
      const long = all.readUInt32BE(at) & 0x7fffffff
      if (at + 4 + long > all.length) break
      yield all.subarray(at + 4, at + 4 + long)
      at += 4 + long
    }
    left = all.subarray(at)
  }
  await fed
  if (left.length) throw new Error('A file of Stellar’s ended in the middle')
}

/**
 * Which ones were met, by eight bytes of an address. An address is as good as random, so no two share them. Two plain
 * tables and no objects: ten million of them fit in 160 MB.
 */
export function met(first = 1 << 16) {
  let size = first
  let [high, low] = [new Uint32Array(size), new Uint32Array(size)]
  let many = 0
  const put = (h: number, l: number) => {
    let at = (h ^ l) & (size - 1)
    while (high[at] || low[at]) {
      if (high[at] === h && low[at] === l) return false
      at = (at + 1) & (size - 1)
    }
    high[at] = h
    low[at] = l
    many++
    return true
  }
  return {
    /** True the first time. */
    add(h: number, l: number) {
      if (many > size * 0.7) {
        const [was, then] = [high, low]
        size *= 2
        high = new Uint32Array(size)
        low = new Uint32Array(size)
        many = 0
        for (let i = 0; i < was.length; i++) if (was[i] || then[i]) put(was[i] as number, then[i] as number)
      }
      return put(h, l)
    },
    get many() {
      return many
    },
  }
}

export interface Holding {
  who: string
  units: bigint
}
/** The largest so far. Most entries are far too small, and cost one comparison. */
function largest(most: number) {
  let list: Holding[] = []
  let least = 0n
  return {
    add(units: bigint, who: () => string) {
      if (units <= least) return
      list.push({ who: who(), units })
      if (list.length < most * 2) return
      list = top(list, most)
      least = list.at(-1)?.units ?? 0n
    },
    all: () => top(list, most),
  }
}
const top = (list: Holding[], most: number) =>
  list.sort((a, b) => (b.units > a.units ? 1 : b.units < a.units ? -1 : 0)).slice(0, most)

export interface Counted {
  /** Accounts and contracts that have some. */
  many: number
  /** All of it that lies somewhere, in its smallest part. */
  units: bigint
  /** In the pools of Stellar's own exchange. */
  pools: bigint
  top: Holding[]
}

/** Coins to count, each with its contract. */
export type Wanted = readonly { id: string; asset: Asset; contract: string }[]
/** The bytes a coin has in Stellar's files. Lumens have none: they're what an account is made of. */
const bytesOf = (a: Asset) => {
  const code = Buffer.alloc(a.getCode().length > 4 ? 12 : 4)
  code.write(a.getCode())
  return Buffer.concat([
    code,
    Buffer.alloc(4),
    StrKey.decodeEd25519PublicKey(a.getIssuer() as string),
  ]).toString('latin1')
}

/** Takes one entry after the other and knows at the end who has the most. */
export function counting(wanted: Wanted, most: number) {
  const each = wanted.map((w) => ({
    id: w.id,
    many: 0,
    units: 0n,
    pools: 0n,
    seen: met(),
    top: largest(most),
  }))
  const byBytes = new Map(
    wanted.flatMap((w, i) => (w.asset.isNative() ? [] : [[bytesOf(w.asset), i] as const])),
  )
  const byContract = new Map(
    wanted.map((w, i) => [Buffer.from(StrKey.decodeContract(w.contract)).toString('latin1'), i] as const),
  )
  const lumens = wanted.findIndex((w) => w.asset.isNative())
  const pools = met()

  /** Which coin stands here, and where what follows it begins. */
  const coinAt = (b: Buffer, at: number): [number | undefined, number] => {
    const kind = b.readInt32BE(at)
    if (kind === 0) return [lumens < 0 ? undefined : lumens, at + 4]
    if (kind !== COIN4 && kind !== COIN12) return [undefined, at + 36]
    const end = at + 4 + (kind === COIN4 ? 4 : 12) + 36
    return [byBytes.get(b.toString('latin1', at + 4, end)), end]
  }
  const has = (i: number, b: Buffer, key: number, units: bigint, who: () => string) => {
    const e = each[i] as (typeof each)[number]
    // An address and a contract with the same first bytes would be one in eighteen quintillion.
    if (!e.seen.add(b.readUInt32BE(key), b.readUInt32BE(key + 4)) || units <= 0n) return
    e.many++
    e.units += units
    e.top.add(units, who)
  }
  const account = (b: Buffer, at: number) => {
    const key = Buffer.from(b.subarray(at, at + 32))
    return () => StrKey.encodeEd25519PublicKey(key)
  }

  return {
    take(b: Buffer) {
      const what = b.readInt32BE(0)
      if (what === META) return
      const gone = what === DEAD
      // Somebody who no longer has it is met too, so an older file can't bring them back.
      const at = gone ? 4 : 8
      const kind = b.readInt32BE(at)
      if (kind === ACCOUNT) {
        if (lumens < 0) return
        const key = at + 8
        has(lumens, b, key, gone ? 0n : b.readBigInt64BE(key + 32), account(b, key))
      } else if (kind === TRUSTLINE) {
        const key = at + 8
        const [i, end] = coinAt(b, key + 32)
        if (i !== undefined) has(i, b, key, gone ? 0n : b.readBigInt64BE(end), account(b, key))
      } else if (kind === POOL) {
        const key = at + 4
        if (!pools.add(b.readUInt32BE(key), b.readUInt32BE(key + 4)) || gone) return
        const [first, next] = coinAt(b, key + 36)
        const [second, end] = coinAt(b, next)
        for (const [i, from] of [
          [first, end + 4],
          [second, end + 12],
        ] as const) {
          if (i === undefined) continue
          const e = each[i] as (typeof each)[number]
          const units = b.readBigInt64BE(from)
          e.units += units
          e.pools += units
        }
      } else if (kind === DATA) {
        // Its contract, then the key: a list of the word "Balance" and whose it is.
        let k = at + (gone ? 4 : 8)
        if (b.readInt32BE(k) !== 1) return
        const i = byContract.get(b.toString('latin1', k + 4, k + 36))
        if (i === undefined) return
        k += 36
        if (b.readInt32BE(k) !== LIST || b.readInt32BE(k + 8) !== 2 || b.readInt32BE(k + 12) !== WORD) return
        if (b.readInt32BE(k + 16) !== 7 || b.compare(BALANCE, 0, 8, k + 20, k + 28) !== 0) return
        if (b.readInt32BE(k + 28) !== ADDRESS || b.readInt32BE(k + 32) !== 1) return
        const key = k + 36
        let units = 0n
        if (!gone) {
          // How long it's kept, and then what's in it: a map whose first word is "amount".
          const v = key + 36
          if (b.readInt32BE(v) !== MAP || b.readInt32BE(v + 12) !== WORD) return
          if (b.compare(AMOUNT, 0, 8, v + 20, v + 28) !== 0 || b.readInt32BE(v + 28) !== BIG) return
          units = (b.readBigInt64BE(v + 32) << 64n) | b.readBigUInt64BE(v + 40)
        }
        const whose = Buffer.from(b.subarray(key, key + 32))
        has(i, b, key, units, () => StrKey.encodeContract(whose))
      }
    },
    done: (): Map<string, Counted> =>
      new Map(
        each.map((e) => [e.id, { many: e.many, units: e.units, pools: e.pools, top: e.top.all() }] as const),
      ),
  }
}
