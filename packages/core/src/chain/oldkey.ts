/**
 * The key an address had before Stillmine. We hold it for a moment when its owner typed its words. Otherwise it never
 * leaves their own wallet, and every signature is a window there that they say yes to.
 */
import { Keypair, Transaction } from '@stellar/stellar-sdk'
import { hex } from './value.ts'

/** What it's asked for, in the order it happens. `end`: one old permission. `undo` takes our guard's back again. */
export type Asked = 'clean' | 'end' | 'allow' | 'off' | 'undo'

export interface OldKey {
  address: string
  /** In another wallet. A yes can take minutes, and only whole transactions can be signed. */
  theirs?: boolean
  /** `make` is called when it's about to be signed, so a slow yes never lands on something old. */
  sign(make: () => Promise<Transaction>, why: Asked): Promise<Transaction>
}

export const heldKey = (key: Keypair): OldKey & { key: Keypair } => ({
  key,
  address: key.publicKey(),
  sign: async (make) => {
    const t = await make()
    t.sign(key)
    return t
  },
})

/** The other wallet gave back something else than it was asked for. It's never sent. */
export class NotTheSame extends Error {
  override name = 'NotTheSame'
}

/** What another wallet gave back, once it's sure to be what we asked, signed by that address and nobody else. */
export function signedByThem(asked: Transaction, back: string, address: string): Transaction {
  let t: Transaction
  try {
    t = new Transaction(back, asked.networkPassphrase)
  } catch {
    throw new NotTheSame('It can’t be read')
  }
  const hash = t.hash()
  if (hex(hash) !== hex(asked.hash())) throw new NotTheSame('Another transaction came back')
  const owner = Keypair.fromPublicKey(address)
  const its = t.signatures.filter((s) => {
    try {
      return owner.verify(hash, s.signature.toBytes())
    } catch {
      return false
    }
  })
  if (!its[0]) throw new NotTheSame('Another address signed it')
  t.signatures.splice(0, t.signatures.length, its[0])
  return t
}
