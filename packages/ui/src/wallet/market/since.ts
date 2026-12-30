/** How long ago something was, in as few letters as say it, and how many there are of something. */
import { t } from '@lingui/core/macro'
import { day, locale } from '@stillmine/core/say'

const [MINUTE, HOUR, DAY] = [60_000, 3_600_000, 86_400_000]
export function since(at: number, now: number): string {
  const long = Math.max(0, now - at)
  if (long < MINUTE) return t`${Math.floor(long / 1_000)} s ago`
  if (long < HOUR) return t`${Math.floor(long / MINUTE)} min ago`
  if (long < DAY) return t`${Math.floor(long / HOUR)} h ago`
  return day(at, 'short')
}

const MILLION = 1_000_000
/** "128,913", and "8.4M" once nobody reads the rest. */
export const counted = (n: number) =>
  new Intl.NumberFormat(
    locale(),
    n >= MILLION ? { notation: 'compact', maximumFractionDigits: 1 } : {},
  ).format(n)
/** "35.8B". */
export const roughly = (n: number) =>
  new Intl.NumberFormat(locale(), { notation: 'compact', maximumFractionDigits: n < 100 ? 2 : 1 }).format(n)
/** So much of a coin: a crumb keeps the two figures that say how much, and a thousand needs no cents. */
export const some = (n: number) =>
  n >= MILLION
    ? roughly(n)
    : new Intl.NumberFormat(
        locale(),
        n < 1 ? { maximumSignificantDigits: 2 } : { maximumFractionDigits: n >= 1_000 ? 0 : 2 },
      ).format(n)
