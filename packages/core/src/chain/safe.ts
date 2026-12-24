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
  app: 'stillmine/safe/app-key/v1',
  first: 'stillmine/safe/first/v1',
} as const

const part = (from: Uint8Array, label: keyof typeof LABEL) =>
  hkdf(sha256, from, undefined, utf8ToBytes(LABEL[label]), 32)

/** Each lock key is used for one message ever, so the nonce can stay the same. The id ties it to this one safe. */
const box = (key: Uint8Array, id: string) => xchacha20poly1305(key, new Uint8Array(24), fromHex(id))

export interface Safe {
  /** Hash of the opening, in hex. */
  id: string
  opening: Uint8Array
  /** Key fingerprint to that key's sealed secret. */
  secrets: Record<string, Uint8Array>
}

/** Someone who can read safes: a fingerprint and its ML-KEM key. */
export interface Reader {
  key: string
  to: Uint8Array
}

export const newSecret = () => random(32)
/**
 * The first safe's secret, for an address and its number. Worked out from the passkey instead of drawn, so a message
 * that arrives late can never leave the guard with a safe that nobody can make again.
 */
export const firstSecret = (sealing: KeyPair, owner: string, number: bigint) =>
  hkdf(sha256, sealing.secretKey, utf8ToBytes(`${owner} ${number}`), utf8ToBytes(LABEL.first), 32)

/** Added by the opening. It may change the account, signs only the closing, and is gone after it. */
export const strongKey = (secret: Uint8Array) => Keypair.fromRawEd25519Seed(part(secret, 'strong'))
/** Added by the opening too. It signs for apps and is too weak to change the account. */
export const appKey = (secret: Uint8Array) => Keypair.fromRawEd25519Seed(part(secret, 'app'))

/** Locks an opening away for these readers. */
export function makeSafe(opening: Transaction, secret: Uint8Array, readers: Reader[]): Safe {
  const id = hex(opening.hash())
  return {
    id,
    opening: box(part(secret, 'lock'), id).encrypt(opening.toEnvelope().toXdr()),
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
  const envelope = box(part(secret, 'lock'), safe.id).decrypt(safe.opening)
  const opening = new Transaction(toBase64(envelope), passphrase)
  if (hex(opening.hash()) !== safe.id) throw new Error('The opening in this safe is not the one it names')
  return { secret, opening }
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
