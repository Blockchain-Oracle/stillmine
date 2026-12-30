/** Every call the wallet makes to the factory and to a guard. The words match `contracts/`. */
import { Address, hash, xdr } from '@stellar/stellar-sdk'
import {
  address,
  byHash,
  bytes,
  choice,
  fromHex,
  i128,
  list,
  random,
  read,
  struct,
  symbol,
  u32,
} from './value.ts'

export interface Call {
  contract: string
  function: string
  args: xdr.ScVal[]
}

/** A call, and the calls inside it that need the same person's yes. */
export interface Tree extends Call {
  inside: Tree[]
}

/** What the owner lets the guard move: any amount of one coin, or a whole collection. */
export type Grant = { coin: string } | { collection: string }

/** One action's own number, the same on every try. */
export interface ActionNumber {
  /** The block it was made in. The guard refuses it half a day later. */
  made: number
  random: Uint8Array
}

/** One coin in an action. Name each coin once. */
export interface Coin {
  coin: string
  /** Taken from the owner before the calls. */
  take: bigint
  /** The least that must be left to hand back after them. */
  least: bigint
}

/** Another device, or backup words. */
export interface NewKey {
  key: Uint8Array
  proof: Uint8Array
  to: Uint8Array
}

export const MOST = 2n ** 127n - 1n

/** Where a key's guard is, whether or not it's been made. The same sum as the factory's, so nobody has to be asked. */
export function guardAddress(factory: string, first: string, wallet: number, passphrase: string): string {
  const salt = new Uint8Array(36)
  salt.set(fromHex(first))
  new DataView(salt.buffer).setUint32(32, wallet)
  const place = xdr.ContractIdPreimage.contractIdPreimageFromAddress(
    new xdr.ContractIdPreimageFromAddress({ address: new Address(factory).toScAddress(), salt: hash(salt) }),
  )
  const networkId = hash(new TextEncoder().encode(passphrase))
  const id = xdr.HashIdPreimage.envelopeTypeContractId(
    new xdr.HashIdPreimageContractId({ networkId, contractIdPreimage: place }),
  )
  return Address.contract(hash(id.toXdr())).toString()
}

export const newNumber = (block: number): ActionNumber => ({ made: block, random: random(16) })

const leaf = (contract: string, name: string, args: xdr.ScVal[]): Tree => ({
  contract,
  function: name,
  args,
  inside: [],
})
const grant = (g: Grant) =>
  'coin' in g ? choice('Coin', address(g.coin)) : choice('Collection', address(g.collection))
const newKey = (k: NewKey) => struct({ key: bytes(k.key), proof: bytes(k.proof), to: bytes(k.to) })
export const numberValue = (n: ActionNumber) => struct({ made: u32(n.made), random: bytes(n.random) })

/** Exactly what the owner's account agrees to when it gives, renews or ends permissions: nothing but these. */
const permissions = (guard: string, owner: string, grants: Grant[], until: number, amount = MOST): Tree[] =>
  grants.map((g) =>
    'coin' in g
      ? leaf(g.coin, 'approve', [address(owner), address(guard), i128(amount), u32(until)])
      : leaf(g.collection, 'approve_for_all', [address(owner), address(guard), u32(until)]),
  )

/** The same call twice: the guard's key agrees to it alone, the owner also to the permissions inside. */
export const ofOwner = (call: Tree, p: { owner: string; grants: Grant[]; until: number }): Tree => ({
  ...call,
  inside: permissions(call.contract, p.owner, p.grants, p.until),
})

export const factoryCalls = (factory: string) => ({
  create: (first: string, wallet: number) => leaf(factory, 'create', [bytes(fromHex(first)), u32(wallet)]),
  address: (first: string, wallet: number) => leaf(factory, 'address', [bytes(fromHex(first)), u32(wallet)]),
  find: (key: string) => leaf(factory, 'find', [bytes(fromHex(key))]),
})

export const guardCalls = (guard: string) => ({
  protect(p: {
    owner: string
    grants: Grant[]
    until: number
    safe: xdr.ScVal
    /** The key this guard was made for: sha256 of the one that signs, and the one that secrets go to. */
    me: { key: Uint8Array; to: Uint8Array }
    others: NewKey[]
  }) {
    const call = leaf(guard, 'protect', [
      address(p.owner),
      list(p.grants.map(grant)),
      u32(p.until),
      p.safe,
      struct({ key: bytes(p.me.key), to: bytes(p.me.to) }),
      list(p.others.map(newKey)),
    ])
    return { guard: call, owner: ofOwner(call, p) }
  },
  renew: (owner: string, grants: Grant[], until: number): Tree => ({
    ...leaf(guard, 'renew', [list(grants.map(grant)), u32(until)]),
    inside: permissions(guard, owner, grants, until),
  }),
  /** Takes every permission back at once, for someone who leaves. */
  release: (owner: string, grants: Grant[]): Tree => ({
    ...leaf(guard, 'release', [list(grants.map(grant))]),
    inside: permissions(guard, owner, grants, 0, 0n),
  }),
  /** `inside` holds what other contracts ask of the guard, such as a swap taking its coins. */
  run: (n: ActionNumber, coins: Coin[], calls: Call[], inside: Tree[] = []): Tree => ({
    ...leaf(guard, 'run', [
      numberValue(n),
      list(coins.map((c) => struct({ coin: address(c.coin), take: i128(c.take), least: i128(c.least) }))),
      list(
        calls.map((c) =>
          struct({ contract: address(c.contract), function: symbol(c.function), args: list(c.args) }),
        ),
      ),
    ]),
    inside,
  }),
  /** Sends the owner whatever of a coin lies on the guard. Anybody may press it. Guards from before it don't know it. */
  home: (coin: string) => leaf(guard, 'home', [address(coin)]),
  save: (live: string, next: xdr.ScVal) => leaf(guard, 'save', [bytes(fromHex(live)), next]),
  addKey: (key: NewKey, secrets: Record<string, Uint8Array>) =>
    leaf(guard, 'add_key', [
      newKey(key),
      byHash(Object.fromEntries(Object.entries(secrets).map(([id, s]) => [id, bytes(s)]))),
    ]),
  /** Everyone else is off the list, also whoever joined a moment ago. */
  keepOnly: (stay: string[], live: string, next: xdr.ScVal) =>
    leaf(guard, 'keep_only', [list(stay.map((k) => bytes(fromHex(k)))), bytes(fromHex(live)), next]),
  upgrade: (code: string) => leaf(guard, 'upgrade', [bytes(fromHex(code))]),
  done: (n: ActionNumber) => leaf(guard, 'done', [numberValue(n)]),
})

/** The call that pays someone straight from the owner's address. */
export const payment = (p: { coin: string; guard: string; owner: string; to: string; amount: bigint }) =>
  leaf(p.coin, 'transfer_from', [address(p.guard), address(p.owner), address(p.to), i128(p.amount)])

const handedBack = (answer: xdr.ScVal | undefined, which: number): string | undefined => {
  const back = answer && read<unknown>(answer)
  const one = Array.isArray(back) ? back.at(which) : undefined
  return typeof one === 'bigint' ? String(one) : undefined
}
/** What came of it, from what the guard answers: what it handed back of each coin, with what was wanted last. */
export const broughtBy = (answer?: xdr.ScVal) => handedBack(answer, -1)
/** What wasn't needed of the coin it took first. */
export const spareOf = (answer?: xdr.ScVal) => handedBack(answer, 0)
