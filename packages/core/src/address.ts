/** Stellar addresses carry their own check, so a wrong letter is caught here, before anyone is asked anything. */

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
/** First byte of a normal account's address. */
const ACCOUNT = 6 << 3
/** First byte of a normal account's secret key. */
const SECRET = 18 << 3
/** First byte of an address with a number inside: one account, many customers. */
const MANY = 12 << 3
/** First byte of a contract's address. */
const CONTRACT = 2 << 3

function decode(text: string): Uint8Array {
  const out = new Uint8Array((text.length * 5) >> 3)
  let bits = 0
  let held = 0
  let at = 0
  for (const letter of text) {
    held = (held << 5) | LETTERS.indexOf(letter)
    bits += 5
    if (bits >= 8) {
      bits -= 8
      out[at++] = (held >> bits) & 255
      held &= (1 << bits) - 1
    }
  }
  return out
}

/** CRC16-XModem, as Stellar's address standard (SEP-23) asks. */
function check(bytes: Uint8Array): number {
  let crc = 0
  for (const b of bytes) {
    crc ^= b << 8
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
  }
  return crc
}

const right = (text: string, kind: number): boolean => {
  const bytes = decode(text)
  const end = bytes.length - 2
  return (
    bytes[0] === kind && check(bytes.subarray(0, end)) === ((bytes[end] ?? 0) | ((bytes[end + 1] ?? 0) << 8))
  )
}

function encode(bytes: Uint8Array): string {
  let text = ''
  let bits = 0
  let held = 0
  for (const b of bytes) {
    held = (held << 8) | b
    bits += 8
    while (bits >= 5) {
      bits -= 5
      text += LETTERS[(held >> bits) & 31]
    }
    held &= (1 << bits) - 1
  }
  return bits ? text + LETTERS[(held << (5 - bits)) & 31] : text
}

/** True for a normal Stellar address (G…) with no letter wrong. */
export const isAddress = (text: string) => /^G[A-Z2-7]{55}$/.test(text) && right(text, ACCOUNT)

/** True for a normal Stellar secret key (S…) with no letter wrong. */
export const isSecret = (text: string) => /^S[A-Z2-7]{55}$/.test(text) && right(text, SECRET)

/** True for an address with a number inside (M…). Exchanges give each customer their own. */
export const isMany = (text: string) => /^M[A-Z2-7]{68}$/.test(text) && right(text, MANY)

/** True for a contract's address (C…). */
export const isContract = (text: string) => /^C[A-Z2-7]{55}$/.test(text) && right(text, CONTRACT)

/** The contract a value from Stellar's log stands for, if it is one. */
export function contractIn(value: string): string | undefined {
  const bytes = Uint8Array.from(atob(value), (c) => c.charCodeAt(0))
  // "This is an address", then "of a contract", as Stellar writes them.
  if (bytes.length !== 40 || bytes[3] !== 18 || bytes[7] !== 1) return undefined
  return contractFrom(bytes.subarray(8))
}
export const contractFrom = (key: Uint8Array) => written(CONTRACT, key)
export const accountFrom = (key: Uint8Array) => written(ACCOUNT, key)
/** The 32 bytes behind any of them. */
export const bytesOf = (address: string) => decode(address).subarray(1, 33)

/** The account that really gets the money: for M…, the G… inside it. */
export function accountOf(text: string): string {
  if (!isMany(text)) return text
  return written(ACCOUNT, decode(text).subarray(1, 33))
}

function written(kind: number, key: Uint8Array): string {
  const out = new Uint8Array(35)
  out[0] = kind
  out.set(key, 1)
  const sum = check(out.subarray(0, 33))
  out[33] = sum & 255
  out[34] = sum >> 8
  return encode(out)
}
