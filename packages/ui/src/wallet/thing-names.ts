/** What a thing of the market is called in their language. The list itself says it in English, the same for everybody. */
import { t } from '@lingui/core/macro'
import type { Thing } from '@stillmine/core/market'
import { capital, locale } from '@stillmine/core/say'

/** Money of a country has a name of its own in every language, and the device knows all of them. */
const MONEY: Record<string, string> = {
  ...{ EURC: 'EUR', EURZ: 'EUR', GBPZ: 'GBP', ZARZ: 'ZAR', NGNC: 'NGN' },
  ...{ ARS: 'ARS', PEN: 'PEN', JPY: 'JPY' },
}
/** Things that aren't a brand, so they have a word in every language. */
const WORDS: Record<string, () => string> = {
  GOLD: () => t`Gold`,
  SILVER: () => t`Silver`,
  WTI: () => t`Oil`,
  PLATINUM: () => t`Platinum`,
  CETES: () => t`Mexico’s treasury bills`,
  TESOURO: () => t`Brazil’s treasury bonds`,
  USTRY: () => t`US treasury bills`,
  SMH: () => t`Chip makers`,
  XLE: () => t`US energy`,
  TLT: () => t`US 20-year bonds`,
  EWJ: () => t`Japanese companies`,
  EWZ: () => t`Brazilian companies`,
}
export function nameOf({ name, code, kind }: Pick<Thing, 'name' | 'code' | 'kind'>): string {
  const money = kind === 'cash' ? MONEY[code] : undefined
  if (money) return capital(new Intl.DisplayNames(locale(), { type: 'currency' }).of(money) ?? name)
  return WORDS[code]?.() ?? name
}
