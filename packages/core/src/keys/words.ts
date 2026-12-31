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

/** The same things in an order nobody can guess: each draws a number, and they line up by it. */
function mixed<T>(list: readonly T[]): T[] {
  const drawn = crypto.getRandomValues(new Uint32Array(list.length))
  return list
    .map((is, i) => ({ is, at: drawn[i] as number }))
    .sort((a, b) => a.at - b.at)
    .map(({ is }) => is)
}
/** Which words to ask for, to know they were written down. In the order they come. */
export const ask = (count = 3, of = 24): number[] =>
  mixed(Array.from({ length: of }, (_, i) => i + 1))
    .slice(0, count)
    .sort((a, b) => a - b)

/**
 * The right word for that place among others of theirs, mixed up. They're all on the paper, so only somebody who wrote
 * them in order can tell. Tapped and never typed: a page that asks for words to be typed isn't Stillmine.
 */
export function choices(all: string[], n: number, count = 4): string[] {
  const right = all[n - 1] as string
  const others = [...new Set(all)].filter((w) => w !== right)
  return mixed([right, ...mixed(others).slice(0, count - 1)])
}
