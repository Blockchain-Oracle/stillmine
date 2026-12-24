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
