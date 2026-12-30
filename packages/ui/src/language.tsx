/// <reference path="./files.d.ts" />
/** The language on screen: the device's, or the one somebody chose. Only that one is downloaded. */
import { i18n, type Messages } from '@lingui/core'
import { I18nProvider, type TransRenderProps } from '@lingui/react'
import { deviceLanguage, isLanguage, isRight, type Language, language } from '@stillmine/core/say'
import { type ComponentType, Fragment, type ReactNode, useSyncExternalStore } from 'react'
import { more } from './more-words.ts'

export type LanguageChoice = 'device' | Language
const KEPT = 'stillmine-language'

const kept = (): LanguageChoice => {
  try {
    const l = localStorage.getItem(KEPT)
    return isLanguage(l) ? l : 'device'
  } catch {
    return 'device'
  }
}
const meant = (c: LanguageChoice) => (c === 'device' ? deviceLanguage() : c)

/**
 * Some pages' sentences, in one language. Here are those Home needs at once, and those of the pages a moment later:
 * `scripts/sentences.mjs` reads from the imports which is which. Our front page brings its own few.
 */
type Words = (l: Language) => Promise<{ messages: Messages }>
const WALLETS: Record<Language, () => ReturnType<Words>> = {
  en: () => import('./locales/en.po'),
  es: () => import('./locales/es.po'),
  pt: () => import('./locales/pt.po'),
  fr: () => import('./locales/fr.po'),
  id: () => import('./locales/id.po'),
  ar: () => import('./locales/ar.po'),
}
const LATER: typeof WALLETS = {
  en: () => import('./locales/later/later-en.po'),
  es: () => import('./locales/later/later-es.po'),
  pt: () => import('./locales/later/later-pt.po'),
  fr: () => import('./locales/later/later-fr.po'),
  id: () => import('./locales/later/later-id.po'),
  ar: () => import('./locales/later/later-ar.po'),
}
// Each by its name: the phone's builder can't look for one it's only told at the last moment.
const wallets: Words = async (l) => {
  const [all, own] = await Promise.all([WALLETS[l](), more?.(l)])
  return own ? { messages: { ...all.messages, ...own.messages } } : all
}
/** For every page that isn't there with Home. */
export const laterWords: Words = (l) => LATER[l]()

let asked: Language | undefined
let spoken: Language | undefined
/** Whose sentences this visit has needed, and which of those are here in the language on screen. */
const needed = new Set<Words>()
const here = new Set<Words>()

/** Fetches what's missing in this language, then changes to it. */
async function speak(l: Language, words?: Words) {
  asked = l
  if (words) needed.add(words)
  const missing = [...needed].filter((w) => spoken !== l || !here.has(w))
  const got = await Promise.all(missing.map(async (w) => [w, (await w(l)).messages] as const))
  // They've picked another one meanwhile.
  if (asked !== l) return
  if (spoken !== l) here.clear()
  spoken = l
  for (const [w, messages] of got) {
    i18n.load(l, messages)
    here.add(w)
  }
  Object.assign(document.documentElement, { lang: l, dir: isRight(l) ? 'rtl' : 'ltr' })
  // Counted things too: digits are always 0 to 9.
  if (missing.length) i18n.activate(l, `${l}-u-nu-latn`)
}

/** Everything this page would say in it, fetched before it's asked for, so the change itself waits for nothing. */
export const readyLanguage = (l: Language) => Promise.all([...needed].map((words) => words(l)))

/** A page and its words, fetched side by side. If theirs can't be reached it's in English, and never without words. */
export const withWords =
  <T,>(page: () => Promise<T>, words = wallets) =>
  async () => {
    const l = meant(kept())
    // Said already, so nobody waits for it, not even a moment.
    if (spoken === l && asked === l && here.has(words)) return page()
    const [ready] = await Promise.all([page(), speak(l, words).catch(() => speak('en', words))])
    return ready
  }

/** The one they chose on this device, if they ever did. */
export const pickedLanguage = () => {
  try {
    return localStorage.getItem(KEPT) === null ? undefined : kept()
  } catch {
    return undefined
  }
}
/** Written down first, so whatever is drawn again in the new language already reads the new choice. */
export async function setLanguage(c: LanguageChoice) {
  if (c === kept()) return
  const before = keep(c)
  try {
    await speak(meant(c))
  } catch (e) {
    // It couldn't be fetched, so the old one stays. Unless they've picked again meanwhile.
    if (kept() === c) keep(before)
    throw e
  }
}
/** What was there before. Where nothing can be kept it still changes, for as long as this page is open. */
function keep(c: string | null) {
  try {
    const before = localStorage.getItem(KEPT)
    if (c === null) localStorage.removeItem(KEPT)
    else localStorage.setItem(KEPT, c)
    return before
  } catch {
    return null
  }
}

let wallet: ((c: LanguageChoice) => void) | undefined
/** The wallet keeps the same choice, and may be fetched while they're still on our front page. */
export const alsoKeeps = (tell: typeof wallet) => {
  wallet = tell
}
/** Chosen outside the wallet. */
export async function pickLanguage(c: LanguageChoice) {
  wallet?.(c)
  await setLanguage(c)
}

/** What a sentence is drawn with by itself. A browser needs nothing for that, and a phone does. */
let sentence: ComponentType<TransRenderProps> | undefined
export const drawSentences = (With: typeof sentence) => {
  sentence = With
}

const watch = (f: () => void) => i18n.on('change', f)
/** Drawn again from the start in a new language: core's words are plain functions, which React can't see changing. */
export function InLanguage({ children }: { children: ReactNode }) {
  const now = useSyncExternalStore(watch, language)
  return (
    <I18nProvider i18n={i18n} {...(sentence && { defaultComponent: sentence })}>
      <Fragment key={now}>{children}</Fragment>
    </I18nProvider>
  )
}
