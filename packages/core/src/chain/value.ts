/** Turns our own values into the shapes a contract takes, and back. */
import { Address, scValToNative, xdr } from '@stellar/stellar-sdk'

type Value = xdr.ScVal

export const address = (a: string): Value => new Address(a).toScVal()
export const bytes = (b: Uint8Array): Value => xdr.ScVal.scvBytes(b)
export const u32 = (n: number): Value => xdr.ScVal.scvU32(n)
export const i128 = (n: bigint): Value =>
  xdr.ScVal.scvI128(new xdr.Int128Parts({ hi: n >> 64n, lo: n & 0xffff_ffff_ffff_ffffn }))
export const u128 = (n: bigint): Value =>
  xdr.ScVal.scvU128(new xdr.Uint128Parts({ hi: n >> 64n, lo: n & 0xffff_ffff_ffff_ffffn }))
export const symbol = (s: string): Value => xdr.ScVal.scvSymbol(s)
export const list = (values: Value[]): Value => xdr.ScVal.scvVec(values)
/** One choice of several, such as `Grant::Coin(address)`. */
export const choice = (name: string, ...values: Value[]): Value => list([symbol(name), ...values])
/** Named fields. Stellar wants them in order of name. */
export const struct = (fields: Record<string, Value>): Value =>
  xdr.ScVal.scvMap(
    Object.keys(fields)
      .sort()
      .map((k) => new xdr.ScMapEntry({ key: symbol(k), val: fields[k] as Value })),
  )
/** A map from 32-byte names, given in hex. Stellar wants them in order too. */
export const byHash = (entries: Record<string, Value>): Value =>
  xdr.ScVal.scvMap(
    Object.keys(entries)
      .sort()
      .map((k) => new xdr.ScMapEntry({ key: bytes(fromHex(k)), val: entries[k] as Value })),
  )

export const read = <T>(value: Value): T => scValToNative(value) as T

export const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
export const fromHex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (x) => Number.parseInt(x, 16))
export const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i])
export const random = (length: number) => crypto.getRandomValues(new Uint8Array(length))
