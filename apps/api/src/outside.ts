/**
 * Fetching something a stranger named: a coin's logo, a collectible's picture. The name can be a trap for our own
 * network, so only public addresses are ever connected to, checked where the connection is made. A name that answers
 * one thing first and another later gains nothing.
 */
import { Resolver } from 'node:dns/promises'
import { get, type RequestOptions } from 'node:https'
import { BlockList, isIP } from 'node:net'

const PRIVATE = new BlockList()
for (const [net, size] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 3],
] as const)
  PRIVATE.addSubnet(net, size)

/** Everything outside 2000::/3 is private, local or unused. The rest of these hide an older address inside. */
const PUBLIC6 = new BlockList()
PUBLIC6.addSubnet('2000::', 3, 'ipv6')
const HIDES = new BlockList()
for (const [net, size] of [
  ['2001::', 23],
  ['2001:db8::', 32],
  ['2002::', 16],
] as const)
  HIDES.addSubnet(net, size, 'ipv6')

export const isPublic = (ip: string) =>
  isIP(ip) === 4
    ? !PRIVATE.check(ip)
    : isIP(ip) === 6 && PUBLIC6.check(ip, 'ipv6') && !HIDES.check(ip, 'ipv6')

/**
 * Our own questions to the name servers. Node's usual way has a few threads for everything the server does, so a
 * stranger's name that's slow to answer would also hold up our own calls to Stellar.
 */
const names = new Resolver({ timeout: 1_500, tries: 2 })
export async function addressesOf(name: string) {
  const [older, newer] = await Promise.allSettled([names.resolve4(name), names.resolve6(name)])
  const list = (r: PromiseSettledResult<string[]>, family: 4 | 6) =>
    r.status === 'fulfilled' ? r.value.map((address) => ({ address, family })) : []
  const found = [...list(older, 4), ...list(newer, 6)]
  if (!found.length) throw new Error('No such name')
  if (!found.every((f) => isPublic(f.address))) throw new Error('Not a public address')
  return found
}
const onlyPublic: RequestOptions['lookup'] = (name, options, done) =>
  void addressesOf(name).then(
    (found) => {
      const [first] = found
      // Node asks for a list when it wants to try several.
      if ('all' in options && options.all)
        (done as unknown as (e: null, all: typeof found) => void)(null, found)
      else done(null, first?.address ?? '', first?.family)
    },
    (e) => done(e, '', 0),
  )

export interface Fetched {
  type: string
  body: Buffer
}

const HOPS = 3
/** Milliseconds, for all of it. */
const PATIENCE = 9_000

export async function outside(link: string, most: number, signal = AbortSignal.timeout(PATIENCE)) {
  let at = new URL(link)
  for (let hop = 0; hop <= HOPS; hop++) {
    if (
      at.protocol !== 'https:' ||
      (at.port && at.port !== '443') ||
      at.username ||
      isIP(at.hostname.replace(/[[\]]/g, ''))
    )
      throw new Error('Not a link we follow')
    const got = await once(at, most, signal)
    if (!('next' in got)) return got
    at = new URL(got.next, at)
  }
  throw new Error('Too many turns')
}

function once(at: URL, most: number, signal: AbortSignal): Promise<Fetched | { next: string }> {
  return new Promise((done, fail) => {
    const ask = get(
      at,
      { lookup: onlyPublic, signal, headers: { accept: '*/*', 'user-agent': 'wallet' } },
      (r) => {
        const { statusCode = 0, headers } = r
        if (statusCode >= 300 && statusCode < 400 && headers.location) {
          r.destroy()
          return done({ next: headers.location })
        }
        if (statusCode !== 200 || Number(headers['content-length'] ?? 0) > most) {
          r.destroy()
          return fail(new Error(`Said ${statusCode}, ${headers['content-length'] ?? '?'} bytes`))
        }
        const parts: Buffer[] = []
        let size = 0
        r.on('data', (b: Buffer) => {
          size += b.length
          if (size > most) r.destroy(new Error('Too large'))
          else parts.push(b)
        })
        r.on('end', () => done({ type: String(headers['content-type'] ?? ''), body: Buffer.concat(parts) }))
        r.on('error', fail)
      },
    )
    ask.on('error', fail)
  })
}

/** What a picture really is, by its first bytes. What a server says it is isn't believed. */
export function pictureType(b: Buffer): string | undefined {
  const head = b.subarray(0, 12)
  if (head.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return 'image/png'
  if (head[0] === 0xff && head[1] === 0xd8) return 'image/jpeg'
  if (head.toString('latin1', 0, 4) === 'GIF8') return 'image/gif'
  if (head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8) === 'WEBP') return 'image/webp'
  if (/^ftypavi[fs]$/.test(head.toString('latin1', 4))) return 'image/avif'
  if (head.subarray(0, 4).equals(Buffer.from([0, 0, 1, 0]))) return 'image/x-icon'
  const start = b.toString('utf8', 0, 600).trimStart()
  return /^(<\?xml|<!--|<!doctype svg|<svg)/i.test(start) && /<svg[\s>]/i.test(b.toString('utf8', 0, 4_000))
    ? 'image/svg+xml'
    : undefined
}

const GATEWAYS = ['https://ipfs.io/ipfs/', 'https://dweb.link/ipfs/', 'https://gateway.pinata.cloud/ipfs/']

/** The places a link can be read from. IPFS has no address of its own, only a fingerprint. */
export function places(link: string): string[] {
  const path = /^ipfs:\/\/(?:ipfs\/)?([A-Za-z0-9]{40,}.*)$/.exec(link)?.[1]
  if (path) return GATEWAYS.map((g) => g + path)
  return link.startsWith('https://') ? [link] : []
}

/** Written inside the link itself. */
export function inline(link: string): Fetched | undefined {
  const [, type = '', coded, rest = ''] = /^data:([^;,]*)(?:;[^;,]*?)*?(;base64)?,(.*)$/s.exec(link) ?? []
  if (!link.startsWith('data:')) return undefined
  return { type, body: coded ? Buffer.from(rest, 'base64') : loosely(rest) }
}
/** As browsers read it: a % that doesn't start a letter's code is just a %. Drawings are full of them. */
function loosely(text: string): Buffer {
  const from = Buffer.from(text)
  const out = Buffer.alloc(from.length)
  let n = 0
  for (let i = 0; i < from.length; i++) {
    const code = from[i] === 0x25 ? from.toString('latin1', i + 1, i + 3) : ''
    if (/^[0-9a-f]{2}$/i.test(code)) {
      out[n++] = Number.parseInt(code, 16)
      i += 2
    } else out[n++] = from[i] as number
  }
  return out.subarray(0, n)
}

/** From the first place that has it. */
export async function fromAnywhere(link: string, most: number): Promise<Fetched> {
  const here = inline(link)
  if (here) {
    if (here.body.length > most) throw new Error('Too large')
    return here
  }
  let last: unknown = new Error('Not a link we follow')
  for (const place of places(link)) {
    try {
      return await outside(place, most)
    } catch (e) {
      last = e
    }
  }
  throw last
}
