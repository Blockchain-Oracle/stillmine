/**
 * The way Solana writes addresses and signatures: 58 letters and digits, without the four that look alike. In a file of
 * its own, because Home reads them too.
 */
const LETTERS = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

/** The bytes it stands for. Nothing for anything else, and an address is 32 of them. */
export function fromLetters(text: string, size = 32): Uint8Array | undefined {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,90}$/.test(text)) return undefined
  let n = 0n
  for (const c of text) n = n * 58n + BigInt(LETTERS.indexOf(c))
  const all = n.toString(16).padStart(size * 2, '0')
  if (all.length > size * 2) return undefined
  const bytes = Uint8Array.from(all.match(/../g) ?? [], (b) => Number.parseInt(b, 16))
  return inLetters(bytes) === text ? bytes : undefined
}
export function inLetters(bytes: Uint8Array): string {
  let n = bytes.reduce((a, b) => a * 256n + BigInt(b), 0n)
  let text = ''
  for (; n; n /= 58n) text = LETTERS[Number(n % 58n)] + text
  for (const b of bytes) {
    if (b) break
    text = `1${text}`
  }
  return text
}
export const isSolana = (text: string) => !!fromLetters(text)
export const fromHex = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (b) => Number.parseInt(b, 16))
export const inHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')

/** "cctp-forward", and no more: Circle brings it to its end there and pays that network's fee out of ours. */
export const CARRY = '636374702d666f72776172640000000000000000000000000000000000000000'
/** The same, and it opens the account for dollars on the way: 33 bytes follow, and the first of them says so. */
const OPENS = `${CARRY.slice(0, 56)}0000002101`
/**
 * What goes with dollars to Solana. There the bridge only names an account, and nobody can tell from it whose it is.
 * So the person's own address always goes with them.
 */
export const carryTo = (owner: Uint8Array, opens?: boolean) => (opens ? OPENS : CARRY) + inHex(owner)
/** Whose it is, read back. Whether the account is really theirs has to be worked out: anyone can write anything here. */
export function carriedTo(words: string): { to: string; opens?: true } | undefined {
  for (const start of [CARRY, OPENS])
    if (words.startsWith(start) && words.length === start.length + 64)
      return { to: inLetters(fromHex(words.slice(-64))), ...(start === OPENS && { opens: true as const }) }
  return undefined
}
