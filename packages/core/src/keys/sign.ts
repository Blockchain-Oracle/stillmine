/**
 * The wallet's quantum-safe keys, from a passkey's 32 secret bytes, and what they sign.
 * Nothing here is stored: the keys are made when needed and wiped after.
 */
import { utf8ToBytes } from '@noble/hashes/utils.js'
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js'
import { ml_kem768 } from '@noble/post-quantum/ml-kem.js'
import { type KeyPair, type Keys, part } from './derive.ts'

/** Part of the recipe in `derive.ts`: never change these either. */
const SIGN = 'stillmine/sign/ml-dsa-65/v1'
const SEAL = 'stillmine/seal/ml-kem-768/v1'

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

/** Both keys of one device, or of backup words. */
export const keysOf = (secret: Uint8Array): Keys => ({
  signing: signingKey(secret),
  sealing: sealingKey(secret),
})

/** What a signature is for. One made for one thing is refused for any other. Also in `contracts/common`. */
export const PURPOSE = {
  /** Approves an action. */
  approve: 'stillmine/approve/v1',
  /** Says "I belong to this guard". */
  belong: 'stillmine/belong/v1',
  /** Says something in public. No contract takes it, so it can never move money. */
  say: 'stillmine/say/v1',
} as const
export type Purpose = keyof typeof PURPOSE

export const sign = (message: Uint8Array, key: KeyPair, purpose: Purpose) =>
  ml_dsa65.sign(message, key.secretKey, { context: utf8ToBytes(PURPOSE[purpose]) })

export const verify = (signature: Uint8Array, message: Uint8Array, publicKey: Uint8Array, purpose: Purpose) =>
  ml_dsa65.verify(signature, message, publicKey, { context: utf8ToBytes(PURPOSE[purpose]) })
