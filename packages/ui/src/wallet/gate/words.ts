/** What's said before a wallet is open, in one language. Whoever has one never downloads it. */
import type { Messages } from '@lingui/core'
import type { Language } from '@stillmine/core/say'

const SAID: Record<Language, () => Promise<{ messages: Messages }>> = {
  en: () => import('./locales/first-en.po'),
  es: () => import('./locales/first-es.po'),
  pt: () => import('./locales/first-pt.po'),
  fr: () => import('./locales/first-fr.po'),
  id: () => import('./locales/first-id.po'),
  ar: () => import('./locales/first-ar.po'),
}
export const firstWords = (l: Language) => SAID[l]()
