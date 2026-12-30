/** The language on screen, and how it writes numbers, dates and lists. One place, so everything changes together. */
import { i18n, type MessageDescriptor } from '@lingui/core'

/** Each by the name its own speakers use. `as`: how it writes numbers, when the device doesn't say. */
export const LANGUAGES = {
  en: { name: 'English', as: 'en-US' },
  es: { name: 'Español', as: 'es-419' },
  pt: { name: 'Português', as: 'pt-BR' },
  fr: { name: 'Français', as: 'fr-FR' },
  id: { name: 'Bahasa Indonesia', as: 'id-ID' },
  ar: { name: 'العربية', as: 'ar', right: true },
} as const
export type Language = keyof typeof LANGUAGES
export const isLanguage = (x: unknown): x is Language => typeof x === 'string' && x in LANGUAGES

// English is in the code itself, so it can be said before any other language has arrived, and in plain Node.
if (!i18n.locale) i18n.loadAndActivate({ locale: 'en', messages: {} })

/** An amount and its coin never part at the end of a line. */
const together = (text: string) => text.replace(/(\d) (?=[A-Z][A-Z\d]{2,11}\b)/g, '$1\u00a0')
export const say = (m: MessageDescriptor) => together(i18n._(m))
export const language = (): Language => (isLanguage(i18n.locale) ? i18n.locale : 'en')
export const isRight = (l: Language = language()) => 'right' in LANGUAGES[l]

const wants = (): readonly string[] => globalThis.navigator?.languages ?? []
/** The first language the device asks for that we speak. */
export const deviceLanguage = (): Language =>
  wants()
    .map((w) => w.split('-')[0])
    .find(isLanguage) ?? 'en'

/** For `Intl`. Someone's own country decides the marks, if they read this language there. Digits are always 0 to 9, as on every exchange. */
export function locale(): string {
  const now = language()
  const theirs = wants().find((w) => w.split('-')[0] === now && w.includes('-'))
  return `${theirs?.replace(/-u-.*$/, '') ?? LANGUAGES[now].as}-u-nu-latn`
}

const ARABIC = /[\u0620-\u064a]/
/**
 * Amounts, codes and short addresses keep their own order inside a sentence that runs right to left. An amount with a
 * word in it, as in "3 million", is read the way its word is.
 */
export const ltr = (text: string) =>
  isRight() ? `${ARABIC.test(text) ? '\u2067' : '\u2066'}${together(text)}\u2069` : together(text)
/** For a line that starts with it. */
export const capital = (text: string) => text.charAt(0).toLocaleUpperCase(locale()) + text.slice(1)
/** "XLM, USDC, and AQUA". */
export const listed = (all: string[]) => new Intl.ListFormat(locale(), { type: 'conjunction' }).format(all)
/** "XLM, USDC, or AQUA". */
export const either = (all: string[]) => new Intl.ListFormat(locale(), { type: 'disjunction' }).format(all)
/** The mark before the decimals: 12.5 here, 12,5 there. */
export const point = () => new Intl.NumberFormat(locale()).format(1.1).charAt(1)
/** 0.024 to "2.4%". */
export const percent = (part: number, digits = 1) =>
  new Intl.NumberFormat(locale(), {
    style: 'percent',
    ...{ minimumFractionDigits: digits, maximumFractionDigits: digits },
  }).format(part)
/** "December 12", with the year only when it's another one. */
export const day = (at: number, month: 'long' | 'short' = 'long') =>
  new Date(at).toLocaleDateString(locale(), {
    ...{ month, day: 'numeric' },
    ...(new Date(at).getFullYear() !== new Date().getFullYear() && { year: 'numeric' }),
  })
