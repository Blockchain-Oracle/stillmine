/**
 * What somebody may call themselves in public, and when two names are too alike. The wallet uses the first part to
 * answer while they type, and our server has the last word with the same code.
 */
export const NAME = {
  ...{ least: 3, most: 18 },
  /** Their old one stays theirs this long after a change, so nobody can take it and pretend to be them. */
  kept: 30 * 86_400_000,
  /** Changes in that time. */
  changes: 3,
  /** Nobody speaks for us, or for Stellar. */
  held: ['stillmine', 'stellar', 'support', 'admin', 'help', 'account'],
} as const

export type NameWhy =
  | { code: 'signs' | 'short' | 'long' | 'alphabet' | 'address' | 'taken' | 'often' }
  | { code: 'held'; word: string }
  | { code: 'like'; name: string }

/** Written the one way it's kept. */
export const tidyName = (said: string) => said.normalize('NFC').trim().replace(/\s+/g, ' ')

const SIGNS = /^[\p{L}\p{M}\p{Nd} ._-]+$/u
/** Whole names in one of these. Japanese is written with three at once. */
const ALPHABETS = [
  ...[/\p{Script=Latin}/u, /\p{Script=Cyrillic}/u, /\p{Script=Greek}/u, /\p{Script=Arabic}/u],
  ...[/\p{Script=Hebrew}/u, /\p{Script=Devanagari}/u, /\p{Script=Bengali}/u, /\p{Script=Tamil}/u],
  ...[/\p{Script=Thai}/u, /\p{Script=Hangul}/u, /\p{Script=Georgian}/u, /\p{Script=Armenian}/u],
  ...[/\p{Script=Ethiopic}/u, /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u],
]
const ofOneAlphabet = (name: string) => {
  const letters = [...name].filter((c) => /\p{L}/u.test(c))
  const [first] = letters
  const its = first && ALPHABETS.find((a) => a.test(first))
  return !first || (!!its && letters.every((c) => its.test(c)))
}

/** Letters of other alphabets that look like a Latin one, and numbers and pairs that do. */
const LOOKS: Record<string, string> = {
  ...{ а: 'a', в: 'b', с: 'c', ԁ: 'd', е: 'e', ё: 'e', һ: 'h', н: 'h', і: 'l', ї: 'l', ј: 'j', к: 'k' },
  ...{
    ӏ: 'l',
    м: 'm',
    о: 'o',
    р: 'p',
    ԛ: 'q',
    г: 'r',
    ѕ: 's',
    т: 't',
    у: 'y',
    ѵ: 'v',
    ԝ: 'w',
    х: 'x',
    ь: 'b',
  },
  ...{
    α: 'a',
    β: 'b',
    ε: 'e',
    η: 'n',
    ι: 'l',
    κ: 'k',
    ν: 'v',
    ο: 'o',
    ρ: 'p',
    τ: 't',
    υ: 'u',
    χ: 'x',
    ω: 'w',
  },
  ...{ ı: 'l', ł: 'l', ø: 'o', đ: 'd', ħ: 'h', ß: 'b', æ: 'ae', œ: 'oe' },
  ...{ '0': 'o', '1': 'l', i: 'l', j: 'j', '5': 's', '8': 'b' },
}
/** What's left when everything that can be told apart only by looking closely is gone. Two people never share one. */
export function bareName(name: string): string {
  const plain = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
  const looks = [...plain].map((c) => LOOKS[c] ?? c).join('')
  return looks
    .replace(/[ ._-]/g, '')
    .replace(/rn/g, 'm')
    .replace(/vv/g, 'w')
}

/** What's wrong with it by itself. Whether somebody has it already only our server knows. */
export function whyName(said: string): NameWhy | undefined {
  const name = tidyName(said)
  if (!name) return undefined
  if (!SIGNS.test(name) || !/[\p{L}\p{Nd}]/u.test(name)) return { code: 'signs' }
  const long = [...name].length
  if (long < NAME.least) return { code: 'short' }
  if (long > NAME.most) return { code: 'long' }
  if (!ofOneAlphabet(name)) return { code: 'alphabet' }
  const bare = bareName(name)
  const word = NAME.held.find((w) => bare.includes(bareName(w)))
  if (word) return { code: 'held', word }
  return undefined
}
