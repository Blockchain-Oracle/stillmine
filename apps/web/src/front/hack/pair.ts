/**
 * A Stellar secret key and the address it belongs to, worked out on this device with the browser's own Ed25519. So the
 * page doesn't ask anybody to believe that the two go together: it checks, and says so only then.
 */
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
/** What a secret key and an address start with: S and G. */
const [SECRET, ADDRESS] = [18 << 3, 6 << 3]
/** What stands before the 32 bytes of a key, where the browser takes one. */
const WRAP = [0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20]

function written(kind: number, bytes: Uint8Array): string {
  const all = [kind, ...bytes]
  let sum = 0
  for (const b of all) {
    sum ^= b << 8
    for (let i = 0; i < 8; i++) sum = (sum & 0x8000 ? (sum << 1) ^ 0x1021 : sum << 1) & 0xffff
  }
  all.push(sum & 255, sum >> 8)
  let [bits, held, out] = [0, 0, '']
  for (const b of all) {
    bits = (bits << 8) | b
    held += 8
    while (held >= 5) {
      out += LETTERS[(bits >> (held - 5)) & 31]
      held -= 5
    }
    bits &= (1 << held) - 1
  }
  return out
}
function read(text: string): Uint8Array | undefined {
  const out: number[] = []
  let [bits, held] = [0, 0]
  for (const letter of text) {
    const five = LETTERS.indexOf(letter)
    if (five < 0) return
    bits = (bits << 5) | five
    held += 5
    if (held >= 8) {
      out.push((bits >> (held - 8)) & 255)
      held -= 8
    }
    bits &= (1 << held) - 1
  }
  return Uint8Array.from(out)
}

/** The address a secret key belongs to. Nothing when it isn't a key, or this browser can't work it out. */
export async function addressOf(secret: string): Promise<string | undefined> {
  try {
    const seed = read(secret)?.slice(1, 33)
    if (!seed || written(SECRET, seed) !== secret) return
    const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from([...WRAP, ...seed]), 'Ed25519', true, [
      'sign',
    ])
    const { x } = await crypto.subtle.exportKey('jwk', key)
    if (!x) return
    const open = atob(x.replaceAll('-', '+').replaceAll('_', '/'))
    return written(
      ADDRESS,
      Uint8Array.from(open, (c) => c.charCodeAt(0)),
    )
  } catch {
    return
  }
}

/** A new pair that holds nothing. Only for working on the page. */
export async function made(): Promise<[key: string, address: string]> {
  const pair = (await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify'])) as CryptoKeyPair
  const [wrapped, open] = await Promise.all([
    crypto.subtle.exportKey('pkcs8', pair.privateKey),
    crypto.subtle.exportKey('raw', pair.publicKey),
  ])
  return [written(SECRET, new Uint8Array(wrapped).slice(-32)), written(ADDRESS, new Uint8Array(open))]
}
