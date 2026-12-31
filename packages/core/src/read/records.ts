/** Records of a contract, straight from Stellar and without its library: Home needs them before that's loaded. */
import { bytesOf } from '../address.ts'
import { type Network, TIME } from '../config/index.ts'
import { reach } from '../reach.ts'
import { type Plain, reads } from './plain.ts'

/** What a record is called: words of the contract's own, addresses and numbers, one inside the other. */
export type Named =
  | string
  | { who: string }
  | { u32: number }
  | { u64: number }
  | { is: boolean }
  /** Names and what they say, in the order of the alphabet, as Stellar keeps them. */
  | { map: [string, Named][] }
  | Named[]

/** The name of one record, as Stellar writes it. Without a name it's the contract itself. `brief`: only kept for a while. */
export function record(contract: string, name?: Named[], brief = false): string {
  const out: number[] = []
  const u32 = (n: number) => out.push(n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255)
  const who = (address: string) => {
    u32(address.startsWith('C') ? 1 : 0)
    // An account says which kind of key it is, and there's only one.
    if (!address.startsWith('C')) u32(0)
    out.push(...bytesOf(address))
  }
  const value = (v: Named): unknown => {
    if (Array.isArray(v)) {
      for (const n of [16, 1, v.length]) u32(n)
      return v.forEach(value)
    }
    if (typeof v === 'string') {
      for (const n of [15, v.length]) u32(n)
      return out.push(...new TextEncoder().encode(v.padEnd((v.length + 3) & ~3, '\0')))
    }
    if ('who' in v) {
      u32(18)
      return who(v.who)
    }
    if ('u32' in v) {
      u32(3)
      return u32(v.u32)
    }
    if ('is' in v) {
      u32(0)
      return u32(v.is ? 1 : 0)
    }
    if ('map' in v) {
      for (const n of [17, 1, v.map.length]) u32(n)
      return v.map.flat().forEach(value)
    }
    for (const n of [5, Math.floor(v.u64 / 2 ** 32), v.u64 % 2 ** 32]) u32(n)
  }
  u32(6)
  who(contract)
  if (name) value(name)
  else u32(20)
  // Kept for good, or only for a while.
  u32(brief ? 0 : 1)
  return btoa(String.fromCharCode(...out))
}

export interface Recorded {
  contract: string
  /** What it's called. Nothing for the contract itself. */
  name?: Plain
  says: Plain
}

/** From the first of their servers that answers. What isn't there is left out. */
export async function readRecords(network: Pick<Network, 'rpc'>, keys: string[], signal?: AbortSignal) {
  let first: unknown
  for (const url of network.rpc)
    try {
      const timer = AbortSignal.timeout(TIME.request)
      const r = await reach(url, {
        ...{ method: 'POST', headers: { 'content-type': 'application/json' } },
        signal: signal ? AbortSignal.any([signal, timer]) : timer,
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getLedgerEntries', params: { keys } }),
      })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      const { result } = (await r.json()) as {
        result?: { entries?: { xdr: string }[] | null; latestLedger: number }
      }
      if (!result) throw new Error('No answer')
      return { block: result.latestLedger, records: (result.entries ?? []).map((e) => recorded(e.xdr)) }
    } catch (e) {
      if (signal?.aborted) throw e
      first ??= e
    }
  throw first
}

function recorded(xdr: string): Recorded {
  const { u32, address, value } = reads(xdr)
  // What kind of record it is, and nothing extra. Then whose, its name, that it's kept for good, and what it says.
  if (u32() !== 6 || u32()) throw new Error('Not a contract’s record')
  const contract = address()
  const name = value()
  u32()
  return { contract, name, says: value() }
}
