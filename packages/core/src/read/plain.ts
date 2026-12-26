/**
 * What a contract was called with, from Stellar's own bytes. Only as much of the format as our own calls use, because
 * the library that knows all of it is far too big for a page that only shows a list.
 */
import { accountFrom, contractFrom } from '../address.ts'

export type Plain = string | number | bigint | boolean | Plain[] | { [name: string]: Plain } | undefined

/** Reads one value after another. It stops at anything our own calls and the pool's records don't hold. */
export function reads(base64: string) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  const view = new DataView(bytes.buffer)
  let at = 0
  const u32 = () => {
    at += 4
    return view.getUint32(at - 4)
  }
  const big = (words: number) => {
    let n = view.getBigInt64(at)
    for (let i = 1; i < words; i++) n = (n << 64n) | view.getBigUint64(at + i * 8)
    at += words * 8
    return n
  }
  const raw = (n = u32()) => {
    const part = bytes.subarray(at, at + n)
    if (part.length < n) throw new RangeError('Too short')
    at += (n + 3) & ~3
    return part
  }
  const many = <T>(one: () => T): T[] => {
    // A list says first whether it's there at all.
    if (!u32()) return []
    const n = u32()
    if (n > bytes.length) throw new RangeError('Too many')
    return Array.from({ length: n }, one)
  }
  const map = () => Object.fromEntries(many(() => [String(value()), value()]))
  const address = () => {
    if (u32()) return contractFrom(raw(32))
    if (u32()) throw new RangeError('Not a key')
    return accountFrom(raw(32))
  }
  const value = (): Plain => {
    const kind = u32()
    if (kind === 0) return !!u32()
    if (kind === 1 || kind === 20) return undefined
    if (kind === 3) return u32()
    if (kind === 5 || kind === 6) return big(1)
    if (kind === 9 || kind === 10) return big(2)
    if (kind === 13) return Array.from(raw(), (b) => b.toString(16).padStart(2, '0')).join('')
    if (kind === 14 || kind === 15) return new TextDecoder().decode(raw())
    if (kind === 16) return many(value)
    if (kind === 17) return map()
    if (kind === 18) return address()
    // A contract itself: the code it runs, then what it keeps.
    if (kind !== 19) throw new RangeError('Not one of ours')
    if (!u32()) raw(32)
    return map()
  }
  return { u32, address, value }
}

/** Nothing when it holds anything we don't use. */
export function plain(base64: string): Plain {
  try {
    return reads(base64).value()
  } catch {
    return undefined
  }
}
