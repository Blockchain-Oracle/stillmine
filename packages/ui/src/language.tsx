/** The language on screen: the device's, or the one somebody chose. Only that one is downloaded. */
import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { deviceLanguage, isLanguage, isRight, type Language, language } from '@stillmine/core/say'
import { Fragment, type ReactNode, useSyncExternalStore } from 'react'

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

let latest = 0
let spoken: Language | undefined
export async function speak(l: Language) {
  const mine = ++latest
  if (spoken === l) return
  const { messages } = await import(`./locales/${l}.po`)
  // They've picked another one meanwhile.
  if (mine !== latest) return
  spoken = l
  Object.assign(document.documentElement, { lang: l, dir: isRight(l) ? 'rtl' : 'ltr' })
  // Counted things too: digits are always 0 to 9.
  i18n.loadAndActivate({ locale: l, locales: `${l}-u-nu-latn`, messages })
}

/** A page and its words, fetched side by side. If theirs can't be reached it's in English, and never without words. */
export const withWords =
  <T,>(page: () => Promise<T>) =>
  async () => {
    const [ready] = await Promise.all([page(), speak(meant(kept())).catch(() => speak('en'))])
    return ready
  }

/** Changes nothing until the new language is here. */
export async function setLanguage(c: LanguageChoice) {
  if (c === kept()) return
  await speak(meant(c))
  try {
    localStorage.setItem(KEPT, c)
  } catch {
    // It still changes, for as long as this page is open.
  }
}

const watch = (f: () => void) => i18n.on('change', f)
/** Drawn again from the start in a new language: core's words are plain functions, which React can't see changing. */
export function InLanguage({ children }: { children: ReactNode }) {
  const now = useSyncExternalStore(watch, language)
  return (
    <I18nProvider i18n={i18n}>
      <Fragment key={now}>{children}</Fragment>
    </I18nProvider>
  )
}
