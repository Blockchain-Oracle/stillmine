/**
 * A safe holds the one way to change a locked account: an *opening*, a transaction Stellar already agreed to, which
 * brings in a one-time key. It's kept in the guard, in public, so it's locked with a secret, and the secret is sealed
 * to each of the wallet's keys. Any one of them can open it. Nobody else can.
 */
import { xchacha20poly1305 } from '@noble/ciphers/chacha.js'
import { hkdf } from '@noble/hashes/hkdf.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { utf8ToBytes } from '@noble/hashes/utils.js'
import { ml_kem768 } from '@noble/post-quantum/ml-kem.js'
import { Keypair, Transaction, type xdr } from '@stellar/stellar-sdk'
import type { KeyPair } from '../keys/derive.ts'
import { byHash, bytes, fromHex, hex, random, struct } from './value.ts'

/** Everything in a safe comes from its secret. Changing a label makes stored safes unreadable: never change one. */
const LABEL = {
  lock: 'stillmine/safe/lock/v1',
  seal: 'stillmine/safe/seal/v1',
  strong: 'stillmine/safe/strong-key/v1',
  strongSpare: 'stillmine/safe/strong-key/spare/v1',
  app: 'stillmine/safe/app-key/v1',
  first: 'stillmine/safe/first/v1',
  next: 'stillmine/safe/next/v1',
  mark: 'stillmine/safe/mark/v1',
  markSpare: 'stillmine/safe/mark/spare/v1',
} as const

const part = (from: Uint8Array, label: keyof typeof LABEL) =>
  hkdf(sha256, from, undefined, utf8ToBytes(LABEL[label]), 32)

/** Each lock key is used for one message ever, so the nonce can stay the same. The id ties it to this one safe. */
const box = (key: Uint8Array, id: string) => xchacha20poly1305(key, new Uint8Array(24), fromHex(id))

export interface Safe {
  /** Hash of the opening, in hex. */
  id: string
  opening: Uint8Array
  /** A key's name to its sealed secret. */
  secrets: Record<string, Uint8Array>
}

/** Someone who can read safes: a name and its ML-KEM key. */
export interface Reader {
  key: string
  to: Uint8Array
}

export const newSecret = () => random(32)

/** What a safe is for: the address, the number it's locked at, and the network. The same address can be on both. */
export interface Place {
  owner: string
  number: bigint
  passphrase: string
}

/**
 * The first safe's secret, for an address and its number. Worked out from the passkey instead of drawn, so a message
 * that arrives late can never leave the guard with a safe that nobody can make again.
 */
export const firstSecret = (sealing: KeyPair, { owner, number, passphrase }: Place) =>
  hkdf(
    sha256,
    sealing.secretKey,
    utf8ToBytes(`${passphrase} ${owner} ${number}`),
    utf8ToBytes(LABEL.first),
    32,
  )

/**
 * Every later safe's secret, worked out the same way, so the device that made a change can always make it again. Who
 * can read it is part of the sum: a phone that's cut off must never have seen the same secret in an earlier try.
 */
export const nextSecret = (
  sealing: KeyPair,
  { owner, number, passphrase }: Place,
  readers: readonly string[],
  /** How many before this one have been read by someone who shouldn't. */
  spoiled = 0,
) =>
  hkdf(
    sha256,
    sealing.secretKey,
    utf8ToBytes(
      `${passphrase} ${owner} ${number} ${[...readers].sort().join(' ')}${spoiled ? ` ${spoiled}` : ''}`,
    ),
    utf8ToBytes(LABEL.next),
    32,
  )

/**
 * The two ways into a locked account. Stellar only takes the spare once the first has been used, worked or not. All of
 * the first is public from the moment it's sent, so nothing in it may help anyone build the spare: each has its own
 * one-time key and its own mark.
 */
export const WAYS = ['first', 'spare'] as const
export type WayIn = (typeof WAYS)[number]
export type Ways = Record<WayIn, Transaction>

export const wayMark = (secret: Uint8Array, way: WayIn) =>
  part(secret, way === 'first' ? 'mark' : 'markSpare')

/** Added by an opening. It may change the account, signs only what this change needs, and is gone after it. */
export const strongKey = (secret: Uint8Array, way: WayIn) =>
  Keypair.fromRawEd25519Seed(part(secret, way === 'first' ? 'strong' : 'strongSpare'))
export const strongKeys = (secret: Uint8Array) => WAYS.map((w) => strongKey(secret, w))
/** Added in the middle, when it's opened for another site. It signs what that site asks, and can't change the account. */
export const appKey = (secret: Uint8Array) => Keypair.fromRawEd25519Seed(part(secret, 'app'))

/** How a safe is written. The first byte, so a later kind can be told apart. */
const KIND = 2

function pack({ first, spare }: Ways): Uint8Array {
  const a = first.toEnvelope().toXdr()
  const b = spare.toEnvelope().toXdr()
  const both = new Uint8Array(5 + a.length + b.length)
  both[0] = KIND
  new DataView(both.buffer).setUint32(1, a.length)
  both.set(a, 5)
  both.set(b, 5 + a.length)
  return both
}

function unpack(b: Uint8Array, passphrase: string): Ways {
  const one = (x: Uint8Array) => new Transaction(toBase64(x), passphrase)
  if (b[0] !== KIND) throw new Error('A kind of safe we don’t know')
  const end = 5 + new DataView(b.buffer, b.byteOffset).getUint32(1)
  return { first: one(b.slice(5, end)), spare: one(b.slice(end)) }
}

/** Locks the ways in away for these readers. */
export function makeSafe(ways: Ways, secret: Uint8Array, readers: Reader[]): Safe {
  const id = hex(ways.first.hash())
  return {
    id,
    opening: box(part(secret, 'lock'), id).encrypt(pack(ways)),
    secrets: Object.fromEntries(readers.map((r) => [r.key, sealTo(r.to, secret, id)])),
  }
}

/** Seals a safe's secret to one more reader. */
export function sealTo(to: Uint8Array, secret: Uint8Array, id: string): Uint8Array {
  const { cipherText, sharedSecret } = ml_kem768.encapsulate(to)
  const locked = box(part(sharedSecret, 'seal'), id).encrypt(secret)
  sharedSecret.fill(0)
  const sealed = new Uint8Array(cipherText.length + locked.length)
  sealed.set(cipherText)
  sealed.set(locked, cipherText.length)
  return sealed
}

const CIPHER_TEXT = 1088

/** Reads what `sealTo` sealed. Throws for any other key, or if a single bit was changed. */
export function unseal(sealed: Uint8Array, sealing: KeyPair, id: string): Uint8Array {
  const shared = ml_kem768.decapsulate(sealed.slice(0, CIPHER_TEXT), sealing.secretKey)
  const secret = box(part(shared, 'seal'), id).decrypt(sealed.slice(CIPHER_TEXT))
  shared.fill(0)
  return secret
}

/** Reads a safe with one of its keys. Throws if the key can't, or if anything in it was changed. */
export function openSafe(safe: Safe, key: string, sealing: KeyPair, passphrase: string) {
  const sealed = safe.secrets[key]
  if (!sealed) throw new Error('This safe was not sealed for this key')
  const secret = unseal(sealed, sealing, safe.id)
  const ways = unpack(box(part(secret, 'lock'), safe.id).decrypt(safe.opening), passphrase)
  if (hex(ways.first.hash()) !== safe.id) throw new Error('The opening in this safe is not the one it names')
  return { secret, ways }
}

const toBase64 = (b: Uint8Array) => btoa(Array.from(b, (x) => String.fromCharCode(x)).join(''))

/** The shape the guard keeps. */
export const safeValue = (s: Safe): xdr.ScVal =>
  struct({
    id: bytes(fromHex(s.id)),
    opening: bytes(s.opening),
    secrets: byHash(Object.fromEntries(Object.entries(s.secrets).map(([k, v]) => [k, bytes(v)]))),
  })

/** The safe that works now: the one whose opening the account has agreed to. */
export const liveSafe = (safes: Safe[], agreed: { id: string }[]) =>
  safes.find((s) => agreed.some((a) => a.id === s.id))

export interface Way {
  safe: Safe
  secret: Uint8Array
  ways: Ways
  /** `locked`: as it should be. `spare`: the first way in was used up and failed. `open`: a change isn't finished. */
  at: 'locked' | 'spare' | 'open'
}

/** The way in that this key can use now, and how far a change has got. Nothing if this key can't open any. */
export function findWay(
  safes: Safe[],
  signers: { id: string; weight: number }[],
  key: string,
  sealing: KeyPair,
  passphrase: string,
): Way | undefined {
  const has = (id: string) => signers.some((s) => s.id === id && s.weight > 0)
  for (const safe of safes) {
    let found: ReturnType<typeof openSafe>
    try {
      found = openSafe(safe, key, sealing, passphrase)
    } catch {
      continue
    }
    const { secret, ways } = found
    const at = strongKeys(secret).some((k) => has(hex(k.rawPublicKey())))
      ? 'open'
      : has(safe.id)
        ? 'locked'
        : has(hex(ways.spare.hash()))
          ? 'spare'
          : undefined
    if (at) return { safe, secret, ways, at }
  }
  return undefined
}
