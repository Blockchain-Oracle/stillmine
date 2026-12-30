/** Every call the wallet makes to a pocket, the small contract that holds one person's long or short. See `contracts/`. */
import { Address, hash, xdr } from '@stellar/stellar-sdk'
import type { Tree } from './guard.ts'
import { address, i128, read, struct, u32 } from './value.ts'

/** The first kind there is: Lumens, long or short, at 1 or 2 times. */
export const MARGIN = 0

/** Where somebody's pocket is, whether or not it's been made. The same sum as the contract's. */
export function pocketAddress(p: {
  pockets: string
  owner: string
  guard: string
  passphrase: string
  kind?: number
  number?: number
}): string {
  const numbers = new Uint8Array(8)
  new DataView(numbers.buffer).setUint32(0, p.kind ?? MARGIN)
  new DataView(numbers.buffer).setUint32(4, p.number ?? 0)
  const salt = hash(
    new Uint8Array([...address(p.owner).toXdr(), ...address(p.guard).toXdr(), ...numbers] as number[]),
  )
  const place = xdr.ContractIdPreimage.contractIdPreimageFromAddress(
    new xdr.ContractIdPreimageFromAddress({ address: new Address(p.pockets).toScAddress(), salt }),
  )
  const networkId = hash(new TextEncoder().encode(p.passphrase))
  const id = xdr.HashIdPreimage.envelopeTypeContractId(
    new xdr.HashIdPreimageContractId({ networkId, contractIdPreimage: place }),
  )
  return Address.contract(hash(id.toXdr())).toString()
}

const NONE = xdr.ScVal.scvVoid()
const leaf = (contract: string, name: string, args: xdr.ScVal[]): Tree => ({
  ...{ contract, function: name, args, inside: [] },
})

export const pocketsCalls = (pockets: string) => ({
  /** Anybody may make anybody's. Whose it is decides where it is. */
  make: (owner: string, guard: string, kind = MARGIN, number = 0): Tree =>
    leaf(pockets, 'make', [address(owner), address(guard), u32(kind), u32(number)]),
})

/** `who` is the owner's guard, which makes the call itself. `inside` is what the pocket then fetches from it. */
export const pocketCalls = (at: string, who: string) => {
  const brings = (coin: string, amount: bigint): Tree[] =>
    amount > 0n ? [leaf(coin, 'transfer', [address(who), address(at), i128(amount)])] : []
  const one = (name: string, args: xdr.ScVal[], inside: Tree[] = []): Tree => ({
    ...leaf(at, name, [address(who), ...args]),
    inside,
  })
  return {
    open: (p: {
      long: boolean
      times: number
      amount: bigint
      least: bigint
      pool: string
      dollar: string
    }) =>
      one(
        'open',
        [xdr.ScVal.scvBool(p.long), u32(p.times), i128(p.amount), i128(p.least), address(p.pool)],
        brings(p.dollar, p.amount),
      ),
    set: (p: { number: number; version: number; stop: bigint; profit: bigint; follow: number }) =>
      one('set', [u32(p.number), u32(p.version), i128(p.stop), i128(p.profit), u32(p.follow)]),
    add: (p: { number: number; version: number; amount: bigint; dollar: string }) =>
      one('add', [u32(p.number), u32(p.version), i128(p.amount)], brings(p.dollar, p.amount)),
    close: (p: {
      number: number
      version: number
      part: number
      least: bigint
      /** Of what's owed, for a trade that can't pay for itself. */
      brought?: { coin: string; amount: bigint }
      /** Without one nothing is sold. */
      pool?: string
    }) =>
      one(
        'close',
        [
          ...[u32(p.number), u32(p.version), u32(p.part), i128(p.least), i128(p.brought?.amount ?? 0n)],
          p.pool ? address(p.pool) : NONE,
        ],
        p.brought ? brings(p.brought.coin, p.brought.amount) : [],
      ),
    press: (number: number) => one('press', [u32(number)]),
    home: (coin: string) => leaf(at, 'home', [address(coin)]),
    trade: () => leaf(at, 'trade', []),
    held: () => leaf(at, 'held', []),
  }
}

/** One trade as its pocket remembers it. Amounts are whole units, prices the public one of a Lumen with 7 decimals. */
export interface PocketTrade {
  number: number
  version: number
  open: boolean
  long: boolean
  times: number
  put: bigint
  back: bigint
  size: bigint
  worth: bigint
  kept: bigint
  stop: bigint
  profit: bigint
  follow: number
  going: boolean
  seen: bigint
  tries: number
}
export const readTrade = (answer: xdr.ScVal) => read<PocketTrade>(answer)

/** What `margin` is told when it's made. */
export const marginTerms = (t: {
  pockets: string
  lends: string
  dollar: string
  lumens: string
  pool: string
  runner: string
  least: bigint
}) =>
  struct({
    ...{ pockets: address(t.pockets), lends: address(t.lends), dollar: address(t.dollar) },
    ...{ lumens: address(t.lumens), pool: address(t.pool), runner: address(t.runner), least: i128(t.least) },
  })
