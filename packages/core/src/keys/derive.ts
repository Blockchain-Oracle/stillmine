/**
 * From a passkey's 32 secret bytes to the wallet's quantum-safe keys.
 * Nothing here is stored: the keys are made when needed and wiped after.
 */
import { hkdf } from '@noble/hashes/hkdf.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, concatBytes, utf8ToBytes } from '@noble/hashes/utils.js'
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js'
import { ml_kem768 } from '@noble/post-quantum/ml-kem.js'

/**
 * The recipe. The address of a person's guard comes from the first key made with it, and nothing is stored that could
 * bring an old key back, so changing any of this cuts every wallet off: never change it. `known.ts` proves it hasn't.
 */
const SALT = 'stillmine.xyz'
const SIGN = 'stillmine/sign/ml-dsa-65/v1'
const SEAL = 'stillmine/seal/ml-kem-768/v1'

export interface KeyPair {
  publicKey: Uint8Array
  secretKey: Uint8Array
}

const part = (secret: Uint8Array, label: string, length: number) =>
  hkdf(sha256, secret, utf8ToBytes(SALT), utf8ToBytes(label), length)

function make(
  secret: Uint8Array,
  label: string,
  length: number,
  keygen: (seed: Uint8Array) => KeyPair,
): KeyPair {
  if (secret.length !== 32) throw new RangeError('A passkey secret is 32 bytes')
  const seed = part(secret, label, length)
  try {
    return keygen(seed)
  } finally {
    seed.fill(0)
  }
}

/** The key that approves payments. The guard checks it. */
export const signingKey = (secret: Uint8Array) => make(secret, SIGN, 32, (s) => ml_dsa65.keygen(s))

/** The key that opens what this wallet sealed for itself. */
export const sealingKey = (secret: Uint8Array) => make(secret, SEAL, 64, (s) => ml_kem768.keygen(s))

/** What a signature is for. One made for one thing is refused for any other. Also in `contracts/common`. */
export const PURPOSE = {
  /** Approves an action. */
  approve: 'stillmine/approve/v1',
  /** Says "I belong to this guard". */
  belong: 'stillmine/belong/v1',
} as const
export type Purpose = keyof typeof PURPOSE

export const sign = (message: Uint8Array, key: KeyPair, purpose: Purpose) =>
  ml_dsa65.sign(message, key.secretKey, { context: utf8ToBytes(PURPOSE[purpose]) })

export const verify = (signature: Uint8Array, message: Uint8Array, publicKey: Uint8Array, purpose: Purpose) =>
  ml_dsa65.verify(signature, message, publicKey, { context: utf8ToBytes(PURPOSE[purpose]) })

/** Both keys of one device, or of backup words. */
export interface Keys {
  signing: KeyPair
  sealing: KeyPair
}

/**
 * How a guard and the factory know a device: one name over both its keys, given as sha256 of each. So nobody can keep
 * the name and swap the key that secrets are sealed to. The same sum as in `contracts/common`.
 */
export const nameFrom = (signing: Uint8Array, sealing: Uint8Array) =>
  bytesToHex(sha256(concatBytes(signing, sealing)))
/** From the public keys themselves. */
export const nameOfPublic = (signing: Uint8Array, sealing: Uint8Array) =>
  nameFrom(sha256(signing), sha256(sealing))
export const nameOf = (k: Keys) => nameOfPublic(k.signing.publicKey, k.sealing.publicKey)

/** Twelve letters that tell two keys apart. Made from the public key, so it's safe to show. */
export const shortName = (publicKey: Uint8Array) =>
  bytesToHex(sha256(publicKey))
    .slice(0, 12)
    .replace(/(.{4})(?=.)/g, '$1 ')

export function wipe(...secrets: (Uint8Array | KeyPair)[]) {
  for (const s of secrets) (s instanceof Uint8Array ? s : s.secretKey).fill(0)
}
