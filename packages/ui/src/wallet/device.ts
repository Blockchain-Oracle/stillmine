import { t } from '@lingui/core/macro'

/**
 * What this device is, in the words its owner would use. Shown on their other devices, so a lost one can be told apart.
 * Kept in English, because those may be in another language: `deviceName` says it in this one's.
 */
export function thisDevice(): string {
  const { userAgent: a, maxTouchPoints } = navigator
  if (/iPhone/.test(a)) return 'iPhone'
  // An iPad says it's a Mac. No Mac has a touch screen.
  if (/iPad/.test(a) || (/Macintosh/.test(a) && maxTouchPoints > 1)) return 'iPad'
  if (/Android/.test(a)) return 'Android phone'
  const browser = [
    ['Edg/', 'Edge'],
    ['Firefox/', 'Firefox'],
    ['Chrome/', 'Chrome'],
    ['Safari/', 'Safari'],
  ].find(([is]) => a.includes(is as string))?.[1]
  const on = [
    ['Mac', 'Mac'],
    ['Windows', 'Windows'],
    ['CrOS', 'Chromebook'],
    ['Linux', 'Linux'],
  ].find(([is]) => a.includes(is as string))?.[1]
  return `${browser ?? 'Browser'}${on ? ` on ${on}` : ''}`
}
export function deviceName(kept: string): string {
  if (kept === 'Android phone') return t`Android phone`
  const [, browser = kept, on] = /^(.+) on (.+)$/.exec(kept) ?? []
  const named = browser === 'Browser' ? t`Browser` : browser
  return on ? t`${named} on ${on}` : named
}
export const deviceKind = (kept: string) => (/ on /.test(kept) ? 'laptop' : 'phone')
/** Whether an app can be opened from here. */
export const inHand = () => deviceKind(thisDevice()) === 'phone'
