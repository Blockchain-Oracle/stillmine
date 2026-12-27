/**
 * How a message gets to a phone that's in somebody's pocket. Only Apple and Google can wake one, so it goes to them, and
 * to nobody in between.
 */
import { execFile } from 'node:child_process'
import { createPrivateKey, type KeyObject, sign } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { type ClientHttp2Session, connect } from 'node:http2'
import type { PhoneKind } from '@stillmine/core/server'
import type { Phone } from './store.ts'

export interface Message {
  title: string
  text: string
  /** What the phone calls the address or the site it's about. Whoever carries it can't tell which one that is. */
  mark: string
  /** The page that opens when it's pressed. `hash`: its receipt there, once that's been read. */
  opens: 'activity' | 'earn' | 'site'
  hash?: string
  /** Two about the same thing: the second takes the first one's place. At most 64 letters. */
  about: string
  /** Milliseconds it's worth anything. After that nobody should hear it anymore. */
  good: number
}
/** `gone`: that phone doesn't have the app anymore. */
export type Sent = 'ok' | 'gone' | 'failed'
export type Send = (to: Phone, m: Message) => Promise<Sent>

const APP = 'xyz.stillmine.app'
const WAIT = 10_000
const MINUTE = 60_000

const base = (x: object | Buffer) =>
  (Buffer.isBuffer(x) ? x : Buffer.from(JSON.stringify(x))).toString('base64url')
function signed(head: { alg: 'ES256' | 'RS256' } & Record<string, string>, says: object, key: KeyObject) {
  const text = `${base(head)}.${base(says)}`
  return `${text}.${base(sign('sha256', Buffer.from(text), head.alg === 'ES256' ? { key, dsaEncoding: 'ieee-p1363' } : key))}`
}
const now = () => Math.floor(Date.now() / 1_000)

/** What's inside, for the app: where to go when it's pressed. */
const inside = ({ mark, opens, hash }: Message) => ({ mark, opens, ...(hash && { hash }) })
const forApple = (m: Message) => ({
  aps: { alert: { title: m.title, body: m.text }, sound: 'default' },
  body: inside(m),
})

/** `key`: the file Apple gives out once. `team` and `id` say whose it is. */
export function apple(p: { key: string; id: string; team: string; host: string }): Send {
  const key = createPrivateKey(readFileSync(p.key))
  let line: ClientHttp2Session | undefined
  const open = () => {
    if (line && !line.closed && !line.destroyed) return line
    const made = connect(`https://${p.host}`)
    // One that breaks is replaced by the next message.
    made.on('error', () => made.destroy())
    made.unref()
    line = made
    return made
  }
  // Apple wants the same one for at least 20 minutes, and refuses it after an hour.
  let pass = { at: 0, text: '' }
  const proof = () => {
    if (Date.now() - pass.at > 40 * MINUTE)
      pass = { at: Date.now(), text: signed({ alg: 'ES256', kid: p.id }, { iss: p.team, iat: now() }, key) }
    return pass.text
  }
  /** `silent`: the line didn't answer. Whether Apple has it is unknown, and a second one takes the first one's place. */
  const once = (to: Phone, m: Message) =>
    new Promise<Sent | 'silent'>((done) => {
      const on = open()
      const ask = on.request({
        ':method': 'POST',
        ':path': `/3/device/${to.token}`,
        authorization: `bearer ${proof()}`,
        'apns-topic': APP,
        'apns-push-type': 'alert',
        'apns-priority': '10',
        'apns-expiration': String(now() + Math.floor(m.good / 1_000)),
        'apns-collapse-id': m.about.slice(0, 64),
      })
      let [status, said] = [0, '']
      // A line that has gone quiet would swallow everything after this one as well.
      ask.setTimeout(WAIT, () => {
        ask.close()
        on.destroy()
      })
      ask.setEncoding('utf8')
      ask.on('response', (h) => {
        status = Number(h[':status'])
      })
      ask.on('data', (part: string) => {
        if (said.length < 1_000) said += part
      })
      ask.on('error', () => done(status ? 'failed' : 'silent'))
      ask.on('close', () => {
        if (status === 200) return done('ok')
        if (!status) return done('silent')
        done(status === 410 || /BadDeviceToken|DeviceTokenNotForTopic/.test(said) ? 'gone' : 'failed')
      })
      ask.end(JSON.stringify(forApple(m)))
    })
  return async (to, m) => {
    const how = await once(to, m).catch(() => 'silent' as const)
    if (how !== 'silent') return how
    const again = await once(to, m).catch(() => 'silent' as const)
    return again === 'silent' ? 'failed' : again
  }
}

/** `file`: what Google gives a server that may send for one app. */
export function google(file: string): Send {
  const who = JSON.parse(readFileSync(file, 'utf8')) as {
    project_id: string
    client_email: string
    private_key: string
    token_uri: string
  }
  const key = createPrivateKey(who.private_key)
  let pass: { until: number; text: Promise<string> } | undefined
  const fetchPass = async () => {
    const says = {
      ...{ iss: who.client_email, aud: who.token_uri, iat: now(), exp: now() + 3_600 },
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
    }
    const r = await fetch(who.token_uri, {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: signed({ alg: 'RS256', typ: 'JWT' }, says, key),
      }),
      signal: AbortSignal.timeout(WAIT),
    })
    if (!r.ok) throw new Error(`Google said ${r.status}`)
    return ((await r.json()) as { access_token: string }).access_token
  }
  const proof = () => {
    if (!pass || pass.until < Date.now()) {
      const text = fetchPass()
      pass = { until: Date.now() + 50 * MINUTE, text }
      text.catch(() => {
        pass = undefined
      })
    }
    return pass.text
  }
  const once = async (to: Phone, m: Message): Promise<Sent | 'silent'> => {
    try {
      const r = await fetch(`https://fcm.googleapis.com/v1/projects/${who.project_id}/messages:send`, {
        method: 'POST',
        headers: { authorization: `Bearer ${await proof()}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          message: {
            token: to.token,
            data: {
              ...{ title: m.title, message: m.text, channelId: 'default', tag: m.about },
              body: JSON.stringify(inside(m)),
            },
            android: { priority: 'high', ttl: `${Math.floor(m.good / 1_000)}s`, collapse_key: m.about },
          },
        }),
        signal: AbortSignal.timeout(WAIT),
      })
      if (r.ok) return 'ok'
      // Its second answer is for a number that never was one.
      const gone = /UNREGISTERED|not a valid FCM registration token/.test(await r.text())
      return r.status === 404 || gone ? 'gone' : r.status >= 500 ? 'silent' : 'failed'
    } catch {
      return 'silent'
    }
  }
  return async (to, m) => {
    const how = await once(to, m)
    const last = how === 'silent' ? await once(to, m) : how
    return last === 'silent' ? 'failed' : last
  }
}

/** For a developer's own computer: straight into the simulator that's open on it, as if Apple had brought it. */
export const simulator: Send = (_, m) =>
  new Promise((done) => {
    const it = execFile('xcrun', ['simctl', 'push', 'booted', APP, '-'], (e) => done(e ? 'failed' : 'ok'))
    it.stdin?.end(JSON.stringify(forApple(m)))
  })

const env = process.env
/** Without a key from Apple or Google, phones of that kind hear nothing, and the app doesn't offer it. */
export function senders(): Partial<Record<PhoneKind, Send>> {
  const { APPLE_KEY: key, APPLE_KEY_ID: id, APPLE_TEAM: team, GOOGLE_KEY } = env
  if (env.MESSAGES === 'simulator') return { ios: simulator }
  return {
    ...(key && id && team && { ios: apple({ key, id, team, host: env.APPLE_HOST ?? 'api.push.apple.com' }) }),
    ...(GOOGLE_KEY && { android: google(GOOGLE_KEY) }),
  }
}
