/**
 * Backup words: 24 of them hold 32 random bytes, and those make a key by the same recipe as a passkey's. So they're a
 * full key to the wallet, and quantum-safe, unlike the words an old wallet had.
 */
import { entropyToMnemonic, generateMnemonic, mnemonicToEntropy } from '@scure/bip39'
import { wordlist } from '@scure/bip39/wordlists/english.js'

export const newWords = () => generateMnemonic(wordlist, 256)
export const wordsOf = (secret: Uint8Array) => entropyToMnemonic(secret, wordlist)

/** The 32 secret bytes behind 24 words. Nothing for any other number: ours always have 24. Wipe after use. */
export const secretIn = (words: string): Uint8Array | undefined =>
  words.split(' ').length === 24 ? Uint8Array.from(mnemonicToEntropy(words, wordlist)) : undefined

/** Which words to ask for, to know they were written down. In the order they come. */
export function ask(count = 3, of = 24): number[] {
  const all = Array.from({ length: of }, (_, i) => i + 1)
  const picked: number[] = []
  while (picked.length < count) {
    const at = (crypto.getRandomValues(new Uint32Array(1))[0] as number) % all.length
    picked.push(...all.splice(at, 1))
  }
  return picked.sort((a, b) => a - b)
}

const upTo = (n: number) => (crypto.getRandomValues(new Uint32Array(1))[0] as number) % n
/**
 * The right word for that place among others of theirs, mixed up. They're all on the paper, so only somebody who wrote
 * them in order can tell. Tapped and never typed: a page that asks for words to be typed isn't Stillmine.
 */
export function choices(all: string[], n: number, count = 4): string[] {
  const right = all[n - 1] as string
  const others = [...new Set(all)].filter((w) => w !== right)
  const some = [right]
  while (some.length < count && others.length) some.push(...others.splice(upTo(others.length), 1))
  for (let i = some.length - 1; i > 0; i--) {
    const j = upTo(i + 1)
    ;[some[i], some[j]] = [some[j] as string, some[i] as string]
  }
  return some
}
