/**
 * What someone typed to bring in a wallet they already have: recovery words, or a secret key. Read here, on the
 * device, and never sent or saved. Small enough to run on every letter; making the keys is `keysOf`.
 */
import { validateMnemonic } from '@scure/bip39'
import { wordlist } from '@scure/bip39/wordlists/english.js'
import { isAddress, isSecret } from '../address.ts'

export type Typed =
  | { is: 'nothing' }
  | { is: 'words'; words: string }
  | { is: 'secret'; secret: string }
  /** Fine so far. `unfinished`: the last word is still being typed. */
  | { is: 'more'; count: number; unfinished?: string; next: string[] }
  /** `at` counts from one, the way people count their words. */
  | { is: 'wrong-word'; at: number; word: string; near: string[] }
  /** Every word is on the list, but together they can't be anyone's: two are swapped, or one is another real word. */
  | { is: 'wrong-order' }
  | { is: 'too-many'; count: number }
  /** An address (G…), which is safe to share and opens nothing. */
  | { is: 'address' }
  | { is: 'wrong-secret' }

const LENGTHS = [12, 15, 18, 21, 24]
const MOST = 24
const known = new Set(wordlist)

/** Paper, chats and notes add numbers, commas and line breaks. None of them are part of a word. */
const tidy = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/[\u200b-\u200d\u2060\ufeff]/g, '')
    .toLowerCase()
    .replace(/[^a-z]+/g, ' ')
    .trimStart()

/** `left`: they've stopped typing, so the last word counts as finished too. */
export function readTyped(text: string, left = false): Typed {
  const key = text.replace(/\s/g, '').toUpperCase()
  if (isAddress(key)) return { is: 'address' }
  if (isSecret(key)) return { is: 'secret', secret: key }
  // A key is one long run with digits in it. No word has a digit, or twenty letters.
  if (/^S[A-Z2-7]{20,}$/.test(key) && !/\s/.test(text.trim()))
    return key.length < 56 && !left ? { is: 'more', count: 0, next: [] } : { is: 'wrong-secret' }

  const clean = tidy(text)
  const words = clean.split(' ').filter(Boolean)
  if (!words.length) return { is: 'nothing' }
  const last = words.at(-1) as string
  const typing = !left && !clean.endsWith(' ')
  const begins = typing ? wordlist.filter((w) => w.startsWith(last)) : []
  const at = words.findIndex((w, i) => !known.has(w) && !(i === words.length - 1 && begins.length))
  if (at >= 0)
    return { is: 'wrong-word', at: at + 1, word: words[at] as string, near: near(words[at] as string) }
  if (words.length > MOST) return { is: 'too-many', count: words.length }

  if (known.has(last) && LENGTHS.includes(words.length)) {
    const phrase = words.join(' ')
    if (validateMnemonic(phrase, wordlist)) return { is: 'words', words: phrase }
    if (words.length === MOST || (left && words.length === 12)) return { is: 'wrong-order' }
  }
  const whole = known.has(last)
  return {
    is: 'more',
    count: whole ? words.length : words.length - 1,
    ...(!whole && { unfinished: last }),
    next: typing && last.length > 1 && !(whole && begins.length === 1) ? begins.slice(0, 3) : [],
  }
}

/** Puts a word in the place of another, and leaves the rest as it was typed. */
export function putWord(text: string, at: number, word: string): string {
  let n = 0
  return text.replace(/[a-z]+/gi, (w) => (++n === at ? word : w))
}

/** The likeliest words they meant: the fewest letters wrong, then the longest same beginning. */
function near(word: string): string[] {
  const start = (w: string) => {
    let i = 0
    while (i < w.length && w[i] === word[i]) i++
    return i
  }
  const all = wordlist.map((w) => ({ w, off: distance(word, w), start: start(w) }))
  const best = Math.min(...all.map((x) => x.off))
  if (best > Math.min(2, Math.ceil(word.length / 3))) return []
  return all
    .filter((x) => x.off === best)
    .sort((x, y) => y.start - x.start)
    .slice(0, 3)
    .map((x) => x.w)
}

/** Letters to add, drop, change, or swap with the next one. */
function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 9
  const d = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i ? (j ? 0 : i) : j)),
  )
  const at = (i: number, j: number) => d[i]?.[j] ?? 9
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1
      let best = Math.min(at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + same)
      if (a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) best = Math.min(best, at(i - 2, j - 2) + 1)
      ;(d[i] as number[])[j] = best
    }
  return at(a.length, b.length)
}
