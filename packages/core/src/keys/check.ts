/** Does one passkey give the same key everywhere? Used by the "what works so far" page on every surface. */
import { type KeyPair, sealingKey, shortName, sign, signingKey, wipe } from './derive.ts'
import { makesRightKeys, timeKeys } from './known.ts'
import { PasskeyError, type PasskeyProblem, type Passkeys } from './passkey.ts'

const WORDS: Record<PasskeyProblem, string> = {
  unsupported: 'This device can’t make a passkey here.',
  'no-secret': 'This passkey can’t make a safe key. Use your phone, or another passkey.',
  cancelled: 'Cancelled. Nothing was made.',
  'no-answer': 'The prompt never came back. Open this in a full tab.',
  'not-linked': 'Your phone is still checking that this app is ours. Try again in a minute.',
  failed: 'That didn’t work. Try again.',
}

/** What to tell the person when a passkey gave no key. */
export function passkeyWords(e: unknown): string {
  if (!(e instanceof PasskeyError)) return `${WORDS.failed} (${e instanceof Error ? e.message : e})`
  return e.problem === 'failed' ? `${WORDS.failed} (${e.message})` : WORDS[e.problem]
}

export interface PasskeyCheck {
  surface: string
  did: 'made' | 'read'
  /** When, on this device. */
  at: number
  passkey: string
  signing: string
  sealing: string
  /** Milliseconds to make both keys and sign once. */
  ms: number
}

/** Makes the real keys from a passkey, signs once, and keeps only what's public. */
export async function checkPasskey(
  surface: string,
  did: PasskeyCheck['did'],
  passkeys: Passkeys,
): Promise<PasskeyCheck> {
  // Before asking for a face or a finger: a device that gets the maths wrong must never make a wallet.
  if (!makesRightKeys()) throw new PasskeyError('failed', 'This device made a wrong key')
  const { id, secret } = await (did === 'made' ? passkeys.create('Stillmine check') : passkeys.read())
  const kept: KeyPair[] = []
  const start = performance.now()
  try {
    const signing = signingKey(secret)
    kept.push(signing)
    const sealing = sealingKey(secret)
    kept.push(sealing)
    sign(new Uint8Array(32), signing, 'approve')
    const ms = Math.round((performance.now() - start) * 10) / 10
    return {
      surface,
      did,
      at: Date.now(),
      passkey: id.slice(0, 8),
      signing: shortName(signing.publicKey),
      sealing: shortName(sealing.publicKey),
      ms,
    }
  } finally {
    wipe(secret, ...kept)
  }
}

/** Sends a result to our server, so the letters from every device can be read side by side. Nothing secret is in it. */
export async function reportCheck(api: string, r: PasskeyCheck): Promise<void> {
  const answer = await fetch(`${api}/proof`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(r),
  })
  if (!answer.ok) throw new Error(`HTTP ${answer.status}`)
}

/** One line about this device, before any passkey is asked for. */
export const deviceWords = () =>
  makesRightKeys()
    ? `This device makes the right keys, in ${timeKeys()} ms.`
    : 'This device makes the wrong keys, so it can’t hold a wallet.'
