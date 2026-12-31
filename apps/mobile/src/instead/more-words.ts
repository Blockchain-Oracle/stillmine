/**
 * Sentences only the phone's app says, so whoever opens the website doesn't download them. A phone has every word with
 * it already, so those of the later pages come at once too.
 */
import type { Messages } from '@lingui/core'
import type { Language } from '@stillmine/core/say'
import { laterWords } from '@stillmine/ui'

const OURS: Record<Language, () => Promise<{ messages: Messages }>> = {
  en: () => import('../locales/en.po'),
  es: () => import('../locales/es.po'),
  pt: () => import('../locales/pt.po'),
  fr: () => import('../locales/fr.po'),
  id: () => import('../locales/id.po'),
  ar: () => import('../locales/ar.po'),
}
export async function more(l: Language) {
  const [own, later] = await Promise.all([OURS[l](), laterWords(l)])
  return { messages: { ...later.messages, ...own.messages } }
}
