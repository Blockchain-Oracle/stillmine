/**
 * What somebody says in public here: that people may see their page, and what they're called on it. It's signed with
 * their quantum-safe key, for a purpose of its own, so what's signed here can never move money. Our server looks at the
 * wallet's own contract on Stellar to see whose key it is.
 */
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js'
import { NETWORKS, type NetworkId } from '../config/index.ts'
import { type Keys, nameFrom } from '../keys/derive.ts'
import { sign, verify } from '../keys/sign.ts'

const FIRST = 'stillmine/say/v1'
const SITE = 'stillmine.xyz'
/** Milliseconds. A device's clock can be off by some minutes. */
export const SAYS = { fresh: 10 * 60_000, pass: 30 * 86_400_000 } as const

export interface Said {
  network: NetworkId
  guard: string
  owner: string
  /** `page`: people may see it, under this name. `off`: nobody may anymore. */
  does: 'page' | 'off'
  /** Empty: they're called by their address. */
  name: string
  /** The fingerprint of what this device may do small things with, until it's this old. */
  pass: string
  at: number
  /** Used once. */
  once: string
}
export interface Spoken {
  text: string
  key: string
  to: string
  signature: string
}

/** One thing on each line, so whoever reads what was signed can read it. The name is last: it's the only free text. */
const written = (s: Said) =>
  [FIRST, SITE, s.network, s.guard, s.owner, s.does, s.pass, s.at, s.once, s.name].join('\n')

export function saidIn(text: string): Said | undefined {
  const [first, site, network, guard = '', owner = '', does, pass = '', at, once = '', name = '', ...more] =
    text.split('\n')
  if (first !== FIRST || site !== SITE || more.length) return undefined
  if (!Object.hasOwn(NETWORKS, network ?? '') || (does !== 'page' && does !== 'off')) return undefined
  if (!/^[0-9a-f]{64}$/.test(pass) || !/^[0-9a-f]{32}$/.test(once)) return undefined
  const said = {
    network: network as NetworkId,
    guard,
    owner,
    does,
    name,
    pass,
    at: Number(at),
    once,
  } as const
  return written(said) === text ? said : undefined
}

export const speak = (s: Said, { signing, sealing }: Keys): Spoken => {
  const text = written(s)
  return {
    text,
    key: bytesToHex(signing.publicKey),
    to: bytesToHex(sha256(sealing.publicKey)),
    signature: bytesToHex(sign(utf8ToBytes(text), signing, 'say')),
  }
}

/** What was said, and the name of the key that said it. Whether that key is the wallet's own is asked of Stellar. */
export function heard(s: Spoken): (Said & { by: string }) | undefined {
  try {
    const said = saidIn(s.text)
    const [key, to] = [hexToBytes(s.key), hexToBytes(s.to)]
    if (!said || !verify(hexToBytes(s.signature), utf8ToBytes(s.text), key, 'say')) return undefined
    return { ...said, by: nameFrom(sha256(key), to) }
  } catch {
    return undefined
  }
}

/** What our server keeps of a pass. */
export const markOf = (pass: string) => bytesToHex(sha256(hexToBytes(pass)))
