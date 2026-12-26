/** The code a site shows to be connected. Small on its own: a page can tell one from an address before anything loads. */

const CODE = /^wc:[0-9a-f]{64}@2\?\S+$/

/** The code in what they pasted or scanned. Some sites show it inside a link to a wallet. */
export function siteCode(text: string): string | undefined {
  const plain = text.trim()
  if (CODE.test(plain)) return plain
  if (!/^[a-z][a-z0-9+.-]*:/i.test(plain) || plain.length > 2_000) return undefined
  try {
    const inside = new URL(plain).searchParams.get('uri') ?? ''
    return CODE.test(inside) ? inside : undefined
  } catch {
    return undefined
  }
}
/** Meant to be one, and no use: cut short, or of the old kind nobody answers anymore. */
export const brokenCode = (text: string) => /^wc:/i.test(text.trim()) && !siteCode(text)
