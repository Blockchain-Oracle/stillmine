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

/** "12345.6" to "12,345.6" in the person's own format. Works on the text, so large amounts keep every digit. */
export function showAmount(text: string, locale?: string): string {
  const [whole = '0', part] = text.split('.')
  const format = new Intl.NumberFormat(locale)
  const point = format.formatToParts(1.1).find((p) => p.type === 'decimal')?.value ?? '.'
  return format.format(BigInt(whole)) + (part ? point + part : '')
}
