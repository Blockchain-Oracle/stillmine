/** The recipe's known answer. Every device must get the same letters from the same 32 bytes, or its keys are wrong. */
import { fingerprint, type KeyPair, sealingKey, sign, signingKey, verify } from './derive.ts'

const SECRET = Uint8Array.from({ length: 32 }, (_, i) => i)
const ANSWER = { signing: '667f ae3a 0566', sealing: 'd758 4da6 b49e' }

/** True when this device makes the right keys, and what it signs checks out. */
export function makesRightKeys(): boolean {
  const signing: KeyPair = signingKey(SECRET)
  const message = new Uint8Array(32).fill(7)
  return (
    fingerprint(signing.publicKey) === ANSWER.signing &&
    fingerprint(sealingKey(SECRET).publicKey) === ANSWER.sealing &&
    verify(sign(message, signing), message, signing.publicKey)
  )
}
