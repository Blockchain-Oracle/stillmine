import {
  fingerprint,
  type KeyPair,
  PasskeyError,
  type PasskeyProblem,
  type PasskeySecret,
  type Passkeys,
  sealingKey,
  sign,
  signingKey,
  wipe,
} from '@stillmine/core/keys'
import { useState } from 'react'
import { Button, Row } from './parts.tsx'

const WORDS: Record<PasskeyProblem, string> = {
  unsupported: 'This device can’t make a passkey here.',
  'no-secret': 'This passkey can’t make a safe key. Use your phone, or another passkey.',
  cancelled: 'Cancelled. Nothing was made.',
  'no-answer': 'The prompt never came back. Open this in a full tab.',
  failed: 'That didn’t work. Try again.',
}

export interface ProofResult {
  surface: string
  did: 'made' | 'read'
  passkey: string
  signing: string
  sealing: string
  /** When, on this device. */
  at: number
  /** Milliseconds to make both keys and sign once. */
  ms: number
}

/** Makes the real keys from a passkey, signs once, and keeps only what's public. */
function measure(surface: string, did: ProofResult['did'], { id, secret }: PasskeySecret): ProofResult {
  const kept: KeyPair[] = []
  const start = performance.now()
  try {
    const signing = signingKey(secret)
    kept.push(signing)
    const sealing = sealingKey(secret)
    kept.push(sealing)
    sign(new Uint8Array(32), signing)
    return {
      surface,
      did,
      at: Date.now(),
      passkey: id.slice(0, 8),
      signing: fingerprint(signing.publicKey),
      sealing: fingerprint(sealing.publicKey),
      ms: Math.round((performance.now() - start) * 10) / 10,
    }
  } finally {
    wipe(secret, ...kept)
  }
}

/** Does one passkey give the same key everywhere? Make it on one surface, read it on the others, compare the letters. */
export function Proof(props: {
  surface: string
  passkeys: Passkeys
  report?: (r: ProofResult) => Promise<unknown>
}) {
  const [busy, setBusy] = useState<ProofResult['did']>()
  const [done, setDone] = useState<ProofResult[]>([])
  const [problem, setProblem] = useState<string>()

  async function run(did: ProofResult['did']) {
    setBusy(did)
    setProblem(undefined)
    try {
      const secret = await (did === 'made' ? props.passkeys.create('Stillmine proof') : props.passkeys.read())
      const result = measure(props.surface, did, secret)
      setDone((all) => [result, ...all])
      await props
        .report?.(result)
        .catch(() => setProblem('Worked here, but the result couldn’t be sent to us.'))
    } catch (e) {
      const known = e instanceof PasskeyError ? e : new PasskeyError('failed', String(e))
      setProblem(known.problem === 'failed' ? `${WORDS.failed} (${known.message})` : WORDS[known.problem])
    } finally {
      setBusy(undefined)
    }
  }

  return (
    <section className="grid gap-4">
      <header className="grid gap-1">
        <h1 className="text-title">One passkey, one key</h1>
        <p className="font-normal text-muted">
          Make a passkey on one device, then read it on the others. The letters should match.
        </p>
      </header>
      <div className="grid grid-cols-2 gap-2">
        <Button busy={busy === 'made'} disabled={!!busy} onClick={() => run('made')}>
          Make one
        </Button>
        <Button quiet busy={busy === 'read'} disabled={!!busy} onClick={() => run('read')}>
          Read one
        </Button>
      </div>
      {problem && (
        <p role="alert" className="rounded-card bg-bad-bg p-4 text-bad">
          {problem}
        </p>
      )}
      <ul>
        {done.map((r) => (
          <Row
            key={r.at}
            title={<span className="font-mono">{r.signing}</span>}
            note={`${r.did === 'made' ? 'Made' : 'Read'} · ${r.surface} · passkey ${r.passkey}`}
            end={`${r.ms} ms`}
          />
        ))}
      </ul>
    </section>
  )
}

/** Sends a result to our server, so the letters from every device can be read side by side. Nothing secret is in it. */
export const sendProof = (api: string) => async (r: ProofResult) => {
  const answer = await fetch(`${api}/proof`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(r),
  })
  if (!answer.ok) throw new Error(`HTTP ${answer.status}`)
}
