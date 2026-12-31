import assert from 'node:assert/strict'
import { createDecipheriv, createECDH, createPublicKey, hkdfSync, verify } from 'node:crypto'
import { test } from 'node:test'

process.env.DATA = ':memory:'
const { browserFrom, browsers, lockedFor, publicKey } = await import('./web.ts')

/** The example in RFC 8291, section 5. */
const KEY = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4'
const SECRET = 'BTBZMqHH6r4Tts7J_aSIgg'
const THEIRS = 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94'
const TO = 'https://fcm.googleapis.com/fcm/send/abc'

test('locks a message exactly as the standard’s own example does', () => {
  const own = createECDH('prime256v1')
  own.setPrivateKey('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', 'base64url')
  const salt = Buffer.from('DGv6ra1nlYgDCS1FRnbzlw', 'base64url')
  const is = lockedFor({ key: KEY, secret: SECRET }, 'When I grow up, I want to be a watermelon', own, salt)
  assert.equal(
    is.toString('base64url'),
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
  )
})

test('our server only calls whoever makes browsers', () => {
  const is = (to: string) => !!browserFrom(`${to} ${KEY} ${SECRET}`)
  for (const good of [
    TO,
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://web.push.apple.com/abc',
    'https://wns2-par02p.notify.windows.com/w/?token=abc',
  ])
    assert.ok(is(good), good)
  for (const bad of [
    ...[
      'http://fcm.googleapis.com/a',
      'https://localhost/a',
      'https://169.254.169.254/latest',
      'https://10.0.0.1/',
    ],
    ...[
      'https://fcm.googleapis.com.evil.com/',
      'https://evil.com/fcm.googleapis.com',
      'https://fcm.googleapis.com:8443/a',
    ],
    ...[
      'https://a@fcm.googleapis.com/',
      'https://evilnotify.windows.com.co/',
      'file:///etc/passwd',
      'fcm.googleapis.com/a',
    ],
    ...['https://xpush.apple.com/a', 'https://push.apple.com/a'],
  ])
    assert.ok(!is(bad), bad)
  // A point that isn't on the curve, a short secret, and something more behind it.
  assert.ok(!browserFrom(`${TO} ${KEY.slice(0, -4)}AAAA ${SECRET}`))
  assert.ok(!browserFrom(`${TO} ${KEY} abc`))
  assert.ok(!browserFrom(`${TO} ${KEY} ${SECRET} more`))
})

test('a browser can read what it gets, and see that it’s from us', async () => {
  const got: { url: string; head: Headers; body: Uint8Array }[] = []
  const answers = [201]
  const send = browsers((async (url: string, p: RequestInit) => {
    got.push({ url, head: new Headers(p.headers), body: p.body as Uint8Array })
    return new Response(null, { status: answers.shift() ?? 201 })
  }) as unknown as typeof fetch)
  const to = { token: `${TO} ${KEY} ${SECRET}`, kind: 'web', language: 'en' } as const
  const m = {
    title: 'Lumens is at $0.1201',
    text: 'You asked',
    opens: 'coin',
    coin: 'native',
    about: 'a',
    good: 60_000,
  } as const
  assert.equal(await send(to, m), 'ok')
  const [{ url, head, body } = assert.fail()] = got
  assert.equal(url, TO)
  assert.deepEqual([head.get('ttl'), head.get('content-encoding')], ['60', 'aes128gcm'])
  // Read back the way a browser does, with its own half.
  const all = Buffer.from(body)
  const [salt, mine, shut, tag] = [
    all.subarray(0, 16),
    all.subarray(21, 86),
    all.subarray(86, -16),
    all.subarray(-16),
  ]
  const theirs = createECDH('prime256v1')
  theirs.setPrivateKey(THEIRS, 'base64url')
  const both = Buffer.concat([Buffer.from('WebPush: info\0'), theirs.getPublicKey(), mine])
  const from = (k: Uint8Array, s: Uint8Array, i: Uint8Array | string, n: number) =>
    Buffer.from(hkdfSync('sha256', k, s, i, n))
  const shared = from(theirs.computeSecret(mine), Buffer.from(SECRET, 'base64url'), both, 32)
  const open = createDecipheriv(
    'aes-128-gcm',
    from(shared, salt, 'Content-Encoding: aes128gcm\0', 16),
    from(shared, salt, 'Content-Encoding: nonce\0', 12),
  )
  open.setAuthTag(tag)
  const said = Buffer.concat([open.update(shut), open.final()])
    .toString()
    // The mark at the end of the last piece.
    .slice(0, -1)
  assert.deepEqual(JSON.parse(said), {
    title: m.title,
    text: m.text,
    about: 'a',
    opens: 'coin',
    coin: 'native',
  })
  // Signed by the key a browser was given, for that maker and nobody else.
  const [, jwt = '', k] = /^vapid t=(\S+), k=(\S+)$/.exec(head.get('authorization') ?? '') ?? []
  assert.equal(k, publicKey())
  const [h, says = '', sign = ''] = jwt.split('.')
  const point = Buffer.from(publicKey(), 'base64url')
  const [x, y] = [point.subarray(1, 33), point.subarray(33)].map((b) => b.toString('base64url'))
  const key = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x, y } })
  assert.ok(
    verify(
      'sha256',
      Buffer.from(`${h}.${says}`),
      { key, dsaEncoding: 'ieee-p1363' },
      Buffer.from(sign, 'base64url'),
    ),
  )
  assert.equal(JSON.parse(Buffer.from(says, 'base64url').toString()).aud, 'https://fcm.googleapis.com')

  answers.push(410, 503, 201, 400)
  assert.equal(await send(to, m), 'gone')
  // Didn't answer once, and then it did.
  assert.equal(await send(to, m), 'ok')
  assert.equal(await send(to, m), 'failed')
})
