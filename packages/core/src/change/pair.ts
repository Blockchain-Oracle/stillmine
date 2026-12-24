/**
 * Letting a new device in. The device that has the wallet shows a link. The link goes from one screen to the other,
 * never through us, and holds a secret. The new device's code does go through our server, with a mark only that
 * secret can make, so we can pass a code on or lose it, but never swap it for another.
 */
import { hmac } from '@noble/hashes/hmac.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { concatBytes, randomBytes, utf8ToBytes } from '@noble/hashes/utils.js'
import { StrKey } from '@stellar/stellar-sdk'
import { fromHex, hex } from '../chain/value.ts'
import { NETWORKS, type NetworkId } from '../config/index.ts'
import type { DeviceCode } from './index.ts'

export interface Pairing {
  network: NetworkId
  guard: string
  secret: Uint8Array
  /** What the other device knows about this wallet's keys, so the new one can tell them apart too. */
  known?: KnownKey[]
}

/** One key of a wallet. `key` is the start of its name, enough to find it in the guard's own list. */
export interface KnownKey {
  key: string
  is: 'passkey' | 'words'
  /** The day it was added. Missing: nobody knows. */
  at?: number
  /** The device it's on: "iPhone", "Chrome on Mac". */
  on?: string
  /** A passkey its device has moved on from. */
  old?: boolean
}
const DAY = 86_400_000
/** The first letter: a passkey, words, or an old passkey. */
const KNOWN = /^([pwo])([0-9a-f]{16})([0-9a-z]{1,4})(?:_([A-Za-z0-9_]{1,24}))?$/
const MOST = 8
/** A few plain words. Anything else isn't a device's name. */
const plain = (on = '') => on.replace(/[^A-Za-z0-9 ]/g, '').slice(0, 24)
const packKey = (k: KnownKey) => {
  const on = plain(k.on).replaceAll(' ', '_')
  return `${k.old ? 'o' : k.is[0]}${k.key.slice(0, 16)}${Math.floor((k.at ?? 0) / DAY).toString(36)}${on && `_${on}`}`
}
function readKey(text: string): KnownKey | undefined {
  const [, is, key, day, on] = KNOWN.exec(text) ?? []
  if (!is || !key || !day) return undefined
  // The middle of the day, so it's the same date wherever it's read.
  const at = Number.parseInt(day, 36) * DAY
  return {
    key,
    is: is === 'w' ? 'words' : 'passkey',
    ...(at && { at: at + DAY / 2 }),
    ...(on && { on: on.replaceAll('_', ' ') }),
    ...(is === 'o' && { old: true }),
  }
}

/** What our server keeps for a few minutes. All of it is hex. */
export interface PairedCode {
  key: string
  to: string
  proof: string
  mark: string
  /** The device it comes from, in plain words. */
  on?: string
}

const mix = (secret: Uint8Array, what: string, ...rest: Uint8Array[]) =>
  hmac(sha256, secret, concatBytes(utf8ToBytes(`stillmine/pair/${what}/v1`), ...rest))

export const newPairing = (network: NetworkId, guard: string, known: KnownKey[] = []): Pairing => ({
  network,
  guard,
  secret: randomBytes(16),
  ...(known.length && { known: known.slice(0, MOST) }),
})

/** Goes after the # of a link, which a browser never sends to anyone. */
export const pairingText = (p: Pairing) =>
  [p.network, p.guard, hex(p.secret), ...(p.known ? [p.known.map(packKey).join('-')] : [])].join('.')

export function readPairing(text: string): Pairing | undefined {
  const [network = '', guard = '', secret = '', keys, ...more] = text
    .trim()
    .replace(/^.*#add=/, '')
    .split('.')
  if (more.length || !(network in NETWORKS) || !StrKey.isValidContract(guard)) return undefined
  if (!/^[0-9a-f]{32}$/.test(secret)) return undefined
  const known = keys?.split('-').map(readKey) ?? []
  if (known.length > MOST || known.some((k) => !k)) return undefined
  return {
    network: network as NetworkId,
    guard,
    secret: fromHex(secret),
    ...(known.length && { known: known as KnownKey[] }),
  }
}

/** Where the two meet on our server. Says nothing about the secret. */
export const meetingPlace = (p: Pairing) => hex(mix(p.secret, 'place')).slice(0, 32)

const marked = (p: Pairing, c: DeviceCode, on = '') =>
  hex(
    mix(
      p.secret,
      'code',
      utf8ToBytes(p.guard),
      sha256(c.key),
      sha256(c.to),
      sha256(c.proof),
      utf8ToBytes(on),
    ),
  )

export const packCode = (p: Pairing, c: DeviceCode, on = ''): PairedCode => ({
  key: hex(c.key),
  to: hex(c.to),
  proof: hex(c.proof),
  mark: marked(p, c, plain(on)),
  ...(plain(on) && { on: plain(on) }),
})

/** Nothing if it isn't from a device that saw the link. */
export function openCode(p: Pairing, c: PairedCode): (DeviceCode & { on?: string }) | undefined {
  try {
    const code = { key: fromHex(c.key), to: fromHex(c.to), proof: fromHex(c.proof) }
    if (c.on !== undefined && c.on !== plain(c.on)) return undefined
    return marked(p, code, c.on) === c.mark ? { ...code, ...(c.on && { on: c.on }) } : undefined
  } catch {
    return undefined
  }
}
