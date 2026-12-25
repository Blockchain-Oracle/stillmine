/** What has to go before an old key can, and how often its owner will be asked. Light enough for a page to use. */
import type { Asked } from '../chain/oldkey.ts'
import type { Found } from './look.ts'

/** What has to be done. What can't be was named before the person agreed. */
export const toClean = (f: Pick<Found, 'offers' | 'permissions' | 'coins'>) => ({
  offers: f.offers,
  permissions: f.permissions.filter((p) => !p.stays),
  bare: f.coins.filter((c) => c.bare),
})
export const isClean = (f: Found) => Object.values(toClean(f)).every((list) => !list.length)

/** Most changes one transaction can carry. */
export const MOST_STEPS = 100

/**
 * What their own wallet will ask, in order, with nothing going wrong. `tidy`: what has to go first, in one or more.
 * `ends`: permissions, each by itself. Then our guard's own permission, and the switch.
 */
export const asksOf = (f: Pick<Found, 'offers' | 'permissions' | 'coins' | 'waiting'>, leaves: number) => {
  const { offers, permissions } = toClean(f)
  const steps = offers.length + f.waiting.filter((w) => w.ready).length + leaves * 2
  return { tidy: Math.ceil(steps / MOST_STEPS), ends: permissions.length, allow: 1, off: 1 }
}
export const yesses = (...p: Parameters<typeof asksOf>) =>
  Object.values(asksOf(...p)).reduce((sum, n) => sum + n, 0)

/** Which one this is, of all they were told about. After a break the count starts again, but the last two stay the last. */
export function turnOf(why: Asked, count: number, all = 0) {
  const after = why === 'allow' ? 1 : why === 'clean' || why === 'end' ? 2 : 0
  const of = Math.max(all, count + after)
  return { nth: after < 2 ? of - after : count, of }
}
