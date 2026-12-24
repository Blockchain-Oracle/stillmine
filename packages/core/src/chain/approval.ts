/**
 * What a person says yes to. The wallet writes it itself and never signs one it was handed: a lying connection or a
 * hostile coin could have put more inside.
 */

import { sha256 } from '@noble/hashes/sha2.js'
import { Address, buildAuthorizationEntryPreimage, hash, type Keypair, xdr } from '@stellar/stellar-sdk'
import { type Keys, sign } from '../keys/derive.ts'
import type { Tree } from './guard.ts'
import { bytes, hex, list, random, struct } from './value.ts'

export interface Approval {
  /** The guard, or the owner's own account. */
  by: string
  tree: Tree
  /** Stellar accepts it once. */
  nonce: bigint
  /** The last block it can be used in. */
  until: number
}

export function approval(by: string, tree: Tree, until: number): Approval {
  const nonce = new DataView(random(8).buffer).getBigInt64(0)
  return { by, tree, nonce, until }
}

const invocation = (t: Tree): xdr.SorobanAuthorizedInvocation =>
  new xdr.SorobanAuthorizedInvocation({
    function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(
      new xdr.InvokeContractArgs({
        contractAddress: new Address(t.contract).toScAddress(),
        functionName: t.function,
        args: t.args,
      }),
    ),
    subInvocations: t.inside.map(invocation),
  })

/** The form Stellar takes. The newer kind, whose signature also covers who is signing. */
export const entry = (a: Approval, signature: xdr.ScVal = xdr.ScVal.scvVoid()) =>
  new xdr.SorobanAuthorizationEntry({
    credentials: xdr.SorobanCredentials.sorobanCredentialsAddressV2(
      new xdr.SorobanAddressCredentials({
        address: new Address(a.by).toScAddress(),
        nonce: a.nonce,
        signatureExpirationLedger: a.until,
        signature,
      }),
    ),
    rootInvocation: invocation(a.tree),
  })

/** The 32 bytes that get signed. */
export const payload = (a: Approval, passphrase: string) =>
  hash(buildAuthorizationEntryPreimage(entry(a), a.until, passphrase).toXdr())

export const withQuantumKey = (a: Approval, { signing, sealing }: Keys, passphrase: string) =>
  entry(
    a,
    struct({
      key: bytes(signing.publicKey),
      signature: bytes(sign(payload(a, passphrase), signing, 'approve')),
      to: bytes(sha256(sealing.publicKey)),
    }),
  )

/** For the address's old key, once, while it's being switched off. */
export const withOldKey = (a: Approval, key: Keypair, passphrase: string) =>
  entry(
    a,
    list([
      struct({
        public_key: bytes(key.rawPublicKey()),
        signature: bytes(key.sign(payload(a, passphrase))),
      }),
    ]),
  )

/** For a transaction that comes from the owner's own account: whoever approves the transaction approves this. */
export const asOwner = (tree: Tree) =>
  new xdr.SorobanAuthorizationEntry({
    credentials: xdr.SorobanCredentials.sorobanCredentialsSourceAccount(),
    rootInvocation: invocation(tree),
  })

/** Stellar would ask for something the wallet didn't. Nothing gets signed. */
export class Unexpected extends Error {
  override name = 'Unexpected'
}

const say = (by: string, i: xdr.SorobanAuthorizedInvocation) => `${by} ${hex(i.toXdr())}`

/** Compares what a dry run says must be approved with what the wallet wrote. They must be the same, call for call. */
export function onlyThese(
  asked: xdr.SorobanAuthorizationEntry[],
  ours: { by: string; tree: Tree }[],
  source = '',
) {
  const expected = ours.map((a) => say(a.by, invocation(a.tree))).sort()
  const found = asked
    .map((e) => {
      const c = e.credentials
      const by =
        c.type === 'sorobanCredentialsSourceAccount'
          ? source
          : Address.fromScAddress(
              'address' in c.value ? c.value.address : c.value.addressCredentials.address,
            ).toString()
      return say(by, e.rootInvocation)
    })
    .sort()
  const extra = found.filter((f) => !expected.includes(f))
  if (extra.length || found.length !== expected.length)
    throw new Unexpected(`Stellar asks for something else: ${extra.join('; ') || 'less than expected'}`)
}
