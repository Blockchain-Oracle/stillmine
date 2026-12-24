import type { Passkeys } from '@stillmine/core/keys'
import {
  checkPasskey,
  deviceWords,
  type PasskeyCheck,
  passkeyWords,
  reportCheck,
} from '@stillmine/core/keys/check'
import { useEffect, useState } from 'react'
import { Button, Row } from './parts.tsx'

/** Make a passkey on one device, read it on the others, compare the letters. */
export function Proof({ surface, passkeys, api }: { surface: string; passkeys: Passkeys; api: string }) {
  const [busy, setBusy] = useState<PasskeyCheck['did']>()
  const [done, setDone] = useState<PasskeyCheck[]>([])
  const [problem, setProblem] = useState<string>()
  const [device, setDevice] = useState('')
  // After the first paint: the maths holds the screen while it runs.
  useEffect(() => {
    const id = setTimeout(() => setDevice(deviceWords()), 300)
    return () => clearTimeout(id)
  }, [])

  async function run(did: PasskeyCheck['did']) {
    setBusy(did)
    setProblem(undefined)
    try {
      const result = await checkPasskey(surface, did, passkeys)
      setDone((all) => [result, ...all])
      await reportCheck(api, result).catch(() =>
        setProblem('Worked here, but the result couldn’t be sent to us.'),
      )
    } catch (e) {
      setProblem(passkeyWords(e))
    } finally {
      setBusy(undefined)
    }
  }

  return (
    <section className="grid gap-4">
      <header className="grid gap-1">
        <h2 className="text-button">One passkey, one key</h2>
        <p className="font-normal text-soft">
          Make a passkey on one device, then read it on the others. The letters should match.
        </p>
        <p className="min-h-5 font-normal text-soft">{device}</p>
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
        <p role="alert" className="rounded-button bg-ask p-4 text-ask-ink">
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
