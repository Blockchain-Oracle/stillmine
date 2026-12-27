/**
 * Passkeys on iPhone and Android. Same questions as the browser's file in core, asked through the phone.
 *
 * Two traps in the library (3.7.1), both on iPhone. The secret's input must be a Uint8Array: any other kind of buffer
 * turns into an empty one, and gives a real but wrong key. And only the "platform" calls ask for a secret at all; the
 * plain ones also offer security keys, which come back without one.
 */
import { PASSKEY_HOME } from '@stillmine/core/config'
import { PasskeyError, type PasskeyProblem, type Passkeys, PRF_INPUT } from '@stillmine/core/keys/passkey'
import { Passkey } from 'react-native-passkey'

const PROMPT_MS = 120_000

const random = (n: number) => crypto.getRandomValues(new Uint8Array(n))
const url64 = (b: Uint8Array) =>
  btoa(String.fromCharCode(...b))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')

/** iPhones answer in plain base64 and Android in the web's kind. Both become the same 32 bytes. */
function bytes(text: string): Uint8Array {
  const plain = text.replaceAll('-', '+').replaceAll('_', '/').replace(/=+$/, '')
  return Uint8Array.from(atob(plain.padEnd(Math.ceil(plain.length / 4) * 4, '=')), (c) => c.charCodeAt(0))
}

const extensions = () => ({ prf: { eval: { first: new TextEncoder().encode(PRF_INPUT) } } })

const PROBLEMS: Record<string, PasskeyProblem> = {
  UserCancelled: 'cancelled',
  Aborted: 'cancelled',
  Interrupted: 'cancelled',
  NotSupported: 'no-keeper',
  NoCreateOption: 'no-keeper',
  // Nobody answered for two minutes.
  TimedOut: 'cancelled',
}

async function ask<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run()
  } catch (e) {
    const { error = '', message = String(e) } = e as { error?: string; message?: string }
    // Neither phone gives this its own code. iPhone says "webcredentials association", Android "RP ID cannot be validated".
    const unlinked = /webcredentials association|rp ?id cannot be validated/i.test(message)
    throw new PasskeyError(unlinked ? 'not-linked' : (PROBLEMS[error] ?? 'failed'), `${error}: ${message}`)
  }
}

interface Answer {
  id: string
  clientExtensionResults?: { prf?: { enabled?: boolean; results?: { first?: unknown } } } | undefined
}

function secretFrom(answer: Answer): Uint8Array | undefined {
  const first = answer.clientExtensionResults?.prf?.results?.first
  if (typeof first !== 'string') return undefined
  const secret = bytes(first)
  return secret.length === 32 ? secret : undefined
}

export const phonePasskeys: Passkeys = {
  available: async () => Passkey.isSupported(),

  async create(name) {
    const made = (await ask(() =>
      Passkey.createPlatformKey({
        challenge: url64(random(32)),
        rp: { id: PASSKEY_HOME, name: 'Stillmine' },
        // New every time. A repeated id would replace the older passkey, and its wallet with it.
        user: { id: url64(random(32)), name, displayName: name },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          residentKey: 'required',
          requireResidentKey: true,
          userVerification: 'required',
        },
        attestation: 'none',
        timeout: PROMPT_MS,
        extensions: extensions(),
      }),
    )) as Answer
    if (made.clientExtensionResults?.prf?.enabled === false) throw new PasskeyError('no-secret')
    const secret = secretFrom(made)
    // Some phones only give the secret when the passkey is read, so read it once.
    return secret ? { id: made.id, secret } : phonePasskeys.read(made.id)
  },

  async read(id) {
    const answer = (await ask(() =>
      Passkey.getPlatformKey({
        challenge: url64(random(32)),
        rpId: PASSKEY_HOME,
        ...(id && { allowCredentials: [{ id, type: 'public-key' as const }] }),
        userVerification: 'required',
        timeout: PROMPT_MS,
        extensions: extensions(),
      }),
    )) as Answer
    const secret = secretFrom(answer)
    if (!secret) throw new PasskeyError('no-secret')
    return { id: answer.id, secret }
  },
}
