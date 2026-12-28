import assert from 'node:assert/strict'
import { afterEach, mock, test } from 'node:test'
import { checkPasskey, reportCheck } from './check.ts'
import { PasskeyError, type Passkeys } from './passkey.ts'

const NOW = Date.UTC(2026, 11, 28, 12)
afterEach(() => mock.restoreAll())

for (const did of ['made', 'read'] as const)
  test(`a passkey check ${did} on this device wipes the secret and keeps only public letters`, async () => {
    mock.method(Date, 'now', () => NOW)
    const secret = Uint8Array.from({ length: 32 }, (_, i) => i)
    const asked: string[] = []
    const passkeys: Passkeys = {
      available: async () => true,
      create: async () => {
        asked.push('made')
        return { id: 'check-passkey', secret }
      },
      read: async () => {
        asked.push('read')
        return { id: 'check-passkey', secret }
      },
    }
    const result = await checkPasskey('test', did, passkeys)
    assert.deepEqual(asked, [did])
    assert.ok(secret.every((b) => b === 0))
    assert.equal(result.at, NOW)
    assert.equal(result.passkey, 'check-pa')
    assert.match(result.signing, /^[a-f0-9]{4} [a-f0-9]{4} [a-f0-9]{4}$/)
    assert.match(result.sealing, /^[a-f0-9]{4} [a-f0-9]{4} [a-f0-9]{4}$/)
    assert.deepEqual(Object.keys(result).sort(), [
      'at',
      'did',
      'ms',
      'passkey',
      'sealing',
      'signing',
      'surface',
    ])
  })

test('cancelling the passkey check gives no result to send to the server', async () => {
  const cancelled = new PasskeyError('cancelled')
  const passkeys = {
    read: async () => {
      throw cancelled
    },
  } as unknown as Passkeys
  await assert.rejects(checkPasskey('test', 'read', passkeys), (e) => e === cancelled)
})

const result = {
  surface: 'test',
  did: 'read',
  at: NOW,
  passkey: 'check-pa',
  signing: '0000 1111 2222',
  sealing: '3333 4444 5555',
  ms: 12,
} as const

test('the diagnostic report sends its public result as JSON to the configured server', async () => {
  const fetch = mock.method(globalThis, 'fetch', async () => new Response('{}'))
  await reportCheck('https://example.com', result)
  const sent = fetch.mock.calls[0]
  assert.ok(sent)
  const [url, options] = sent.arguments as unknown as [string, RequestInit]
  assert.equal(url, 'https://example.com/proof')
  assert.equal(options.method, 'POST')
  assert.deepEqual(options.headers, { 'content-type': 'application/json' })
  assert.deepEqual(JSON.parse(String(options.body)), result)
})

test('a diagnostic report rejected by the server is never shown as uploaded', async () => {
  mock.method(globalThis, 'fetch', async () => new Response('{}', { status: 503 }))
  await assert.rejects(reportCheck('https://example.com', result), /HTTP 503/)
})
