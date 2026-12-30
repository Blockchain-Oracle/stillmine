/**
 * Messages to a browser: our website, and our extension. They go through whoever made that browser, and only the browser
 * itself can read them: each is locked for it alone, as RFC 8291 says. Every one is signed, so nobody else can send to it.
 */
import {
  createCipheriv,
  createECDH,
  createHash,
  createPrivateKey,
  type ECDH,
  hkdfSync,
  randomBytes,
} from 'node:crypto'
import { DOCS } from '@stillmine/core/config'
import { inside, type Message, type Send, type Sent, signed } from './send.ts'
import { ownKey } from './store.ts'

const CURVE = 'prime256v1'
const WAIT = 10_000
const HOUR = 3_600_000

/**
 * The makers of browsers that carry messages. A browser tells us itself where to send its own, so without this list
 * anybody could have our server call any address there is.
 */
const CARRIERS =
  /^(fcm\.googleapis\.com|([\w-]+\.)+(push\.services\.mozilla|push\.apple|notify\.windows)\.com)$/
/** What a browser gives: where to, its public key, and a secret between it and us. Kept as one line of text. */
interface Browser {
  to: string
  key: string
  secret: string
}
export function browserFrom(token: string): Browser | undefined {
  const [to = '', key = '', secret = '', ...more] = token.split(' ')
  if (more.length || token.length > 1_200 || !URL.canParse(to)) return undefined
  const { protocol, hostname, port, username, password } = new URL(to)
  if (protocol !== 'https:' || port || username || password || !CARRIERS.test(hostname)) return undefined
  return /^B[\w-]{86}$/.test(key) && /^[\w-]{22}$/.test(secret) && onCurve(key)
    ? { to, key, secret }
    : undefined
}
const fresh = () => {
  const own = createECDH(CURVE)
  own.generateKeys()
  return own
}
/** One that isn't a point of the curve could be made to give our own half away. */
const onCurve = (key: string) => {
  try {
    fresh().computeSecret(Buffer.from(key, 'base64url'))
    return true
  } catch {
    return false
  }
}

/** Everything goes in one piece, and this is as large as one may be. */
const SIZE = 4_096
const from = (secret: Buffer, salt: Buffer, info: Buffer | string, long: number) =>
  Buffer.from(hkdfSync('sha256', secret, salt, info, long))
/** `own` and `salt` are new for every message. Only the test gives them, to get the standard's own example. */
export function lockedFor(
  { key, secret }: Pick<Browser, 'key' | 'secret'>,
  text: string,
  own: ECDH = fresh(),
  salt = randomBytes(16),
): Buffer {
  const [theirs, mine] = [Buffer.from(key, 'base64url'), own.getPublicKey()]
  const both = Buffer.concat([Buffer.from('WebPush: info\0'), theirs, mine])
  const shared = from(own.computeSecret(theirs), Buffer.from(secret, 'base64url'), both, 32)
  const [lock, once] = [
    from(shared, salt, 'Content-Encoding: aes128gcm\0', 16),
    from(shared, salt, 'Content-Encoding: nonce\0', 12),
  ]
  const shut = createCipheriv('aes-128-gcm', lock, once)
  const head = Buffer.alloc(5)
  head.writeUInt32BE(SIZE)
  head.writeUInt8(mine.length, 4)
  return Buffer.concat([
    ...[salt, head, mine],
    // The two marks the end of the last piece.
    ...[shut.update(text, 'utf8'), shut.update(Buffer.from([2])), shut.final(), shut.getAuthTag()],
  ])
}

/** Made once, and kept beside the browsers it's for: with another one, none of them would take anything from us. */
const pair = () => {
  const own = createECDH(CURVE)
  own.setPrivateKey(
    ownKey('web', () => fresh().getPrivateKey('base64url')),
    'base64url',
  )
  return own
}
let halves: ECDH | undefined
/** What a browser wants to know before it lets us send to it. */
export const publicKey = () => {
  halves ??= pair()
  return halves.getPublicKey('base64url')
}

export function browsers(fetching: typeof fetch = fetch): Send {
  const open = publicKey()
  const at = Buffer.from(open, 'base64url')
  const key = createPrivateKey({
    format: 'jwk',
    key: {
      ...{ kty: 'EC', crv: 'P-256', d: halves?.getPrivateKey('base64url') },
      ...{ x: at.subarray(1, 33).toString('base64url'), y: at.subarray(33).toString('base64url') },
    },
  })
  /** One for each maker of browsers, good for half a day. They refuse one that's good for more than a day. */
  const passes = new Map<string, { until: number; text: string }>()
  const proof = (aud: string) => {
    const has = passes.get(aud)
    if (has && has.until > Date.now() + HOUR) return has.text
    const until = Date.now() + 12 * HOUR
    const says = { aud, exp: Math.floor(until / 1_000), sub: DOCS }
    const text = signed({ alg: 'ES256', typ: 'JWT' }, says, key)
    passes.set(aud, { until, text })
    return text
  }
  const once = async (b: Browser, m: Message): Promise<Sent | 'silent'> => {
    try {
      const r = await fetching(b.to, {
        method: 'POST',
        headers: {
          authorization: `vapid t=${proof(new URL(b.to).origin)}, k=${open}`,
          ...{ 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream' },
          ...{ ttl: String(Math.floor(m.good / 1_000)), urgency: 'high' },
          // The second about the same thing takes the first one's place, if that's still on its way.
          topic: createHash('sha256').update(m.about).digest('base64url').slice(0, 32),
        },
        body: new Uint8Array(lockedFor(b, JSON.stringify(forBrowser(m)))),
        // It's one address on a list. Where it would send us on to isn't.
        redirect: 'manual',
        signal: AbortSignal.timeout(WAIT),
      })
      await r.body?.cancel()
      if (r.ok) return 'ok'
      if (r.status === 404 || r.status === 410) return 'gone'
      return r.status === 429 || r.status >= 500 ? 'silent' : 'failed'
    } catch {
      return 'silent'
    }
  }
  return async (to, m) => {
    const b = browserFrom(to.token)
    if (!b) return 'gone'
    const how = await once(b, m)
    const last = how === 'silent' ? await once(b, m) : how
    return last === 'silent' ? 'failed' : last
  }
}
const forBrowser = (m: Message) => ({ title: m.title, text: m.text, about: m.about, ...inside(m) })
