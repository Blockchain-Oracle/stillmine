/**
 * What a person says yes to. The wallet writes it itself and never signs one it was handed: a lying connection or a
 * hostile coin could have put more inside.
 */

import { sha256 } from '@noble/hashes/sha2.js'
import {
  Address,
  buildAuthorizationEntryPreimage,
  hash,
  Keypair,
  scValToNative,
  xdr,
} from '@stellar/stellar-sdk'
import { type Keys, nameFrom } from '../keys/derive.ts'
import { sign, verify } from '../keys/sign.ts'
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

export const invocation = (t: Tree): xdr.SorobanAuthorizedInvocation =>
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
const signedPart = (e: xdr.SorobanAuthorizationEntry, until: number, passphrase: string) =>
  hash(buildAuthorizationEntryPreimage(e, until, passphrase).toXdr())
export const payload = (a: Approval, passphrase: string) => signedPart(entry(a), a.until, passphrase)

/**
 * The number an approval goes by when what it approves has none of its own. It comes from the approval, so nobody can
 * hand in the same one twice as if it were two.
 */
const nameIn = (signed: Uint8Array) => hex(signed.slice(0, 16))
export const approvalNumber = (a: Approval, passphrase: string) => nameIn(payload(a, passphrase))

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

/** What an approval holds, once its signature is found to be real. */
export interface Signed {
  /** Who it's by. */
  by: string
  /** Who signed: the name of a quantum-safe key, or the address itself with its own. */
  key: string
  number: string
  until: number
  /** The call it's for, in Stellar's own bytes. */
  call: string
}

/** Nothing if its signature doesn't hold. An approval says who it's by, and anyone can write that. */
export function readApproval(e: xdr.SorobanAuthorizationEntry, passphrase: string): Signed | undefined {
  const { credentials: c, rootInvocation } = e
  if (c.type !== 'sorobanCredentialsAddressV2') return undefined
  if (rootInvocation.function.type !== 'sorobanAuthorizedFunctionTypeContractFn') return undefined
  const by = Address.fromScAddress(c.value.address).toString()
  const until = c.value.signatureExpirationLedger
  const message = signedPart(e, until, passphrase)
  const holds = (key: string): Signed => ({
    ...{ by, key, until, number: nameIn(message) },
    call: rootInvocation.function.value.toXdr('base64'),
  })
  try {
    const said = scValToNative(c.value.signature)
    if (Array.isArray(said)) {
      const own = Keypair.fromPublicKey(by)
      const [only, ...more] = said
      const its = !more.length && hex(only.public_key) === hex(own.rawPublicKey())
      return its && own.verify(message, only.signature) ? holds(by) : undefined
    }
    const { key, signature, to } = said as Record<'key' | 'signature' | 'to', Uint8Array>
    return verify(signature, message, key, 'approve') ? holds(nameFrom(sha256(key), to)) : undefined
  } catch {
    // The wrong shape or length is as good as no signature.
    return undefined
  }
}

/** The numbers of these approvals. Each is good once, however it's written. One we can't read stands for itself. */
export const numbersIn = (approvals: string[], passphrase: string): string[] =>
  approvals.map((a) => {
    try {
      return readApproval(xdr.SorobanAuthorizationEntry.fromXdr(a, 'base64'), passphrase)?.number ?? a
    } catch {
      return a
    }
  })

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
