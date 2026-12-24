/** Stellar amounts are whole numbers of a ten-millionth. They stay whole numbers until they're shown. */
export const DECIMALS = 7

/** "12.3400000" to 123400000n. Refuses anything that isn't a plain decimal with at most `decimals` places. */
export function toUnits(text: string, decimals = DECIMALS): bigint {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(text)
  const [, whole = '', part = ''] = m ?? []
  if (!m || part.length > decimals) throw new RangeError(`Not an amount: ${text}`)
  return BigInt(whole + part.padEnd(decimals, '0'))
}

/** 123400000n to "12.34". Exact, with no rounding. */
export function fromUnits(units: bigint, decimals = DECIMALS): string {
  const s = (units < 0n ? -units : units).toString().padStart(decimals + 1, '0')
  const part = s.slice(-decimals).replace(/0+$/, '')
  return `${units < 0n ? '-' : ''}${s.slice(0, -decimals)}${part && `.${part}`}`
}

/**
 * "12345.6" to "12,345.6", in the person's own format. The part after the point is copied, never recalculated.
 * The whole part of any Stellar amount fits a normal number exactly (the largest is 922 billion). iPhones' engine has
 * no `formatToParts` and can't format a BigInt, so the point is read from a formatted 1.1.
 */
export function showAmount(text: string, locale?: string): string {
  const [whole = '0', part] = text.split('.')
  const format = new Intl.NumberFormat(locale)
  return format.format(Number(whole)) + (part ? format.format(1.1).charAt(1) + part : '')
}

/** Smallest units to what a person reads: 123400000n to "12.34". */
export const showUnits = (units: bigint | string, locale?: string) =>
  showAmount(fromUnits(BigInt(units)), locale)

/** Dollars. Only ever shown beside the exact amount, so a normal number is enough. */
export const showUsd = (usd: number, locale?: string) =>
  new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' }).format(usd)

/** 0.0102 to "1.02%". */
export const showChange = (part: number, locale?: string) =>
  `${new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.abs(part) * 100)}%`
