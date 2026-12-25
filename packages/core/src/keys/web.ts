/** Passkeys in a browser: the website, and the extension's own pages. */
import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser'
import { PASSKEY_HOME } from '../config/index.ts'
import { PasskeyError, type Passkeys, PRF_INPUT } from './passkey.ts'

type Lib = typeof import('@simplewebauthn/browser')
const lib = (): Promise<Lib> => import('@simplewebauthn/browser')

/** Longer than a slow person, shorter than a prompt that hangs for good. */
const PROMPT_MS = 120_000

/** On a developer's own machine the browser only allows "localhost". */
const home = () => (globalThis.location?.hostname === 'localhost' ? 'localhost' : PASSKEY_HOME)

const random = (n: number) => crypto.getRandomValues(new Uint8Array(n))
const url64 = (b: Uint8Array) =>
  btoa(String.fromCharCode(...b))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')

/** The library hands `extensions` to the browser untouched, so the bytes go in as bytes. */
const extensions = () => ({ prf: { eval: { first: new TextEncoder().encode(PRF_INPUT) } } }) as object

function secretFrom(results: unknown): Uint8Array | undefined {
  const first = (results as { prf?: { results?: { first?: ArrayBuffer | ArrayBufferView } } }).prf?.results
    ?.first
  if (!first) return undefined
  return ArrayBuffer.isView(first)
    ? new Uint8Array(first.buffer, first.byteOffset, first.byteLength).slice()
    : new Uint8Array(first).slice()
}

function explain(e: unknown): PasskeyError {
  if (e instanceof PasskeyError) return e
  const err = e as { name?: string; code?: string; message?: string; cause?: { name?: string } }
  const name = err.cause?.name ?? err.name
  if (name === 'NotAllowedError' || name === 'AbortError' || err.code === 'ERROR_CEREMONY_ABORTED')
    return new PasskeyError('cancelled', err.message)
  if (name === 'NotSupportedError' || err.code?.startsWith('ERROR_AUTHENTICATOR_MISSING'))
    return new PasskeyError('unsupported', err.message)
  return new PasskeyError('failed', err.message ?? String(e))
}

/** A prompt that never settles must not leave the screen waiting for ever. */
async function prompt<T>(run: (l: Lib) => Promise<T>): Promise<T> {
  let id: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, no) => {
    id = setTimeout(() => no(new PasskeyError('no-answer')), PROMPT_MS + 5_000)
  })
  try {
    return await Promise.race([lib().then(run), late])
  } catch (e) {
    throw explain(e)
  } finally {
    clearTimeout(id)
  }
}

export const webPasskeys: Passkeys = {
  async available() {
    return (await lib()).browserSupportsWebAuthn()
  },

  async create(name) {
    const optionsJSON: PublicKeyCredentialCreationOptionsJSON = {
      challenge: url64(random(32)),
      rp: { id: home(), name: 'Stillmine' },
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
    }
    const made = await prompt((l) => l.startRegistration({ optionsJSON }))
    const results = made.clientExtensionResults as { prf?: { enabled?: boolean } }
    if (results.prf?.enabled === false) throw new PasskeyError('no-secret')
    const secret = secretFrom(results)
    // Some devices only give the secret when the passkey is read, so read it once.
    return secret ? { id: made.id, secret } : webPasskeys.read(made.id)
  },

  async read(id, here) {
    const optionsJSON: PublicKeyCredentialRequestOptionsJSON = {
      challenge: url64(random(32)),
      rpId: home(),
      ...(id && { allowCredentials: [{ id, type: 'public-key' }] }),
      userVerification: 'required',
      timeout: PROMPT_MS,
      extensions: extensions(),
    }
    const answer = await prompt(async (l) => {
      if (here?.aborted) throw new PasskeyError('cancelled')
      const close = () => l.WebAuthnAbortService.cancelCeremony()
      here?.addEventListener('abort', close)
      return l.startAuthentication({ optionsJSON }).finally(() => here?.removeEventListener('abort', close))
    })
    const secret = secretFrom(answer.clientExtensionResults)
    if (!secret) throw new PasskeyError('no-secret')
    return { id: answer.id, secret }
  },
}
