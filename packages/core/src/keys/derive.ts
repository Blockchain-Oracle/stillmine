/**
 * From a passkey's 32 secret bytes to the wallet's quantum-safe keys.
 * Nothing here is stored: the keys are made when needed and wiped after.
 */
import { hkdf } from '@noble/hashes/hkdf.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js'
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js'
import { ml_kem768 } from '@noble/post-quantum/ml-kem.js'

/** Changing either gives every person a different key: never change them. */
const SIGN = 'stillmine/sign/ml-dsa-65/v1'
const SEAL = 'stillmine/seal/ml-kem-768/v1'

export interface KeyPair {
  publicKey: Uint8Array
  secretKey: Uint8Array
}

const part = (secret: Uint8Array, label: string, length: number) =>
  hkdf(sha256, secret, undefined, utf8ToBytes(label), length)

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

export const sign = (message: Uint8Array, key: KeyPair) => ml_dsa65.sign(message, key.secretKey)

/** Twelve letters that tell two keys apart. Made from the public key, so it's safe to show. */
export const fingerprint = (publicKey: Uint8Array) =>
  bytesToHex(sha256(publicKey))
    .slice(0, 12)
    .replace(/(.{4})(?=.)/g, '$1 ')

export function wipe(...secrets: (Uint8Array | KeyPair)[]) {
  for (const s of secrets) (s instanceof Uint8Array ? s : s.secretKey).fill(0)
}
