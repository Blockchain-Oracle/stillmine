/**
 * What opens in the drawer over a page, which page lies under it, and the way out. One drawer's view can lead to the next:
 * from a person to a receipt of theirs. Then the arrow goes one back, and closing it goes all the way to the page.
 */
import { inDrawer } from './swap/over.ts'

/** Search, a receipt, a payment on its way, somebody they know, getting paid, adding a coin or a collectible, letting a collection be sent, adding money and taking it out, lending and borrowing, what opens the wallet and changing that, another site, or a choice from Settings. */
const OVER =
  /^\/(?:(activity|payment)\/(.+)|people\/[^/]+(?:\/edit)?|find|receive(?:\/.+)?|add(?:\/(?:out|exchange))?|earn\/(?:collect|(?:lend|take-out|borrow|pay-back|put-down|take-back)(?:\/check)?)|protection\/(?:coin|add|old|lost(?:\/(?:shared|rest))?|renewals|change|key\/[^/]+(?:\/cut)?)|settings\/(?:currency|language|hidden|network|remove)|items\/find|item\/[^/]+\/[^/]+\/allow|sites\/[^/]+)$/
/** They open over any of these and leave it as it was. */
const STAYS =
  /^\/((activity|swap|earn|people|settings)?|send(\/(amount|check))?|(coin|item)\/.+|settings\/about|sites|protection(\/(?:devices|words|leave))?)$/
/** Search can open over it, or be the next thing in the drawer that's there. */
export const canFind = (at: string) => inDrawer && (STAYS.test(at) || OVER.test(at))
/** The window that a site's request opens in the browser. Nothing lies under it, so what it's for is all there is. */
const alone = (at: string) => at.startsWith('/sites/') && document.body.dataset.place === 'asks'
export const opensOver = (at: string) => (inDrawer && !alone(at) ? OVER.exec(at) : null)

/** Kept in the browser's own list of pages, with each of them. */
interface Way {
  /** What opened this one. */
  from?: string
  /** The page under the drawer, when what opened this was in the drawer itself. */
  under?: string
  /** How many steps back that page is. Nothing, when the drawer is where they came in. */
  deep?: number
}
export function way(): Way {
  const s: unknown = window.history.state
  const { from, under, deep } = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>
  return {
    ...(typeof from === 'string' && { from }),
    ...(typeof under === 'string' && { under }),
    ...(typeof deep === 'number' && { deep }),
  }
}
/** The page that lies under what stands at `at`. */
export function pageUnder(at: string): string {
  const { from, under } = way()
  const is = under ?? from
  if (is && STAYS.test(is)) return is
  if (at.startsWith('/activity/')) return '/activity'
  if (at.startsWith('/people/')) return '/people'
  if (at.startsWith('/earn/')) return '/earn'
  if (at.startsWith('/settings/')) return '/settings'
  if (at.startsWith('/sites/')) return '/sites'
  if (at.startsWith('/protection/') && at !== '/protection/coin') return '/protection'
  return at.endsWith('/allow') ? at.slice(0, -'/allow'.length) : '/'
}
/** For whatever is opened from `at`: when that's in the drawer, it takes the page under it along. */
export function goesOn(at: string): Way {
  if (!opensOver(at)) return {}
  const { from, deep } = way()
  return { under: pageUnder(at), ...(from !== undefined && { deep: (deep ?? 1) + 1 }) }
}
/** Closes the drawer. Nothing: they came in here, so there's nowhere to go back to. */
export function leave(): boolean {
  const { from, under, deep } = way()
  if (deep) window.history.go(-deep)
  else if (from !== undefined && under === undefined) window.history.back()
  else return false
  return true
}
