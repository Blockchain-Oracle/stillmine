/** The recipe's known answer. Every device must get the same letters from the same 32 bytes, or its keys are wrong. */
import { firstSeed, type KeyPair, shortName } from './derive.ts'
import { sealingKey, sign, signingKey, verify } from './sign.ts'

const SECRET = Uint8Array.from({ length: 32 }, (_, i) => i)
const ANSWER = { signing: '667f ae3a 0566', sealing: 'd758 4da6 b49e', first: '973b 8ccb eec2' }

/** True when this device makes the right keys, and what it signs checks out. */
export function makesRightKeys(): boolean {
  const signing: KeyPair = signingKey(SECRET)
  const sealing = sealingKey(SECRET)
  const message = new Uint8Array(32).fill(7)
  return (
    shortName(signing.publicKey) === ANSWER.signing &&
    shortName(sealing.publicKey) === ANSWER.sealing &&
    shortName(firstSeed(sealing, 'known')) === ANSWER.first &&
    verify(sign(message, signing, 'approve'), message, signing.publicKey, 'approve') &&
    !verify(sign(message, signing, 'belong'), message, signing.publicKey, 'approve')
  )
}

/** How long making both keys and signing once takes on this device. The middle of five, after one to warm up. */
export function timeKeys(): number {
  const message = new Uint8Array(32)
  const once = () => {
    const start = performance.now()
    sealingKey(SECRET)
    sign(message, signingKey(SECRET), 'approve')
    return performance.now() - start
  }
  once()
  const times = Array.from({ length: 5 }, once).sort((a, b) => a - b)
  return Math.round((times[2] ?? 0) * 10) / 10
}
