/** Sentences only the phone's app says, so whoever opens the website doesn't download them. */
import type { Messages } from '@lingui/core'
import type { Language } from '@stillmine/core/say'

const OURS: Record<Language, () => Promise<{ messages: Messages }>> = {
  en: () => import('../locales/en.po'),
  es: () => import('../locales/es.po'),
  pt: () => import('../locales/pt.po'),
  fr: () => import('../locales/fr.po'),
  id: () => import('../locales/id.po'),
  ar: () => import('../locales/ar.po'),
}
export const more = (l: Language) => OURS[l]()
