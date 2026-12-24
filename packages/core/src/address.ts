/** Stellar addresses carry their own check, so a wrong letter is caught here, before anyone is asked anything. */

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
/** First byte of a normal account's address. */
const ACCOUNT = 6 << 3
/** First byte of a normal account's secret key. */
const SECRET = 18 << 3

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
  return bytes[0] === kind && check(bytes.subarray(0, 33)) === ((bytes[33] ?? 0) | ((bytes[34] ?? 0) << 8))
}

/** True for a normal Stellar address (G…) with no letter wrong. */
export const isAddress = (text: string) => /^G[A-Z2-7]{55}$/.test(text) && right(text, ACCOUNT)

/** True for a normal Stellar secret key (S…) with no letter wrong. */
export const isSecret = (text: string) => /^S[A-Z2-7]{55}$/.test(text) && right(text, SECRET)
