/**
 * The page they're on, kept after the `#`. The router's own only hears of Back once `hashchange` comes, a moment after
 * the entry's state has changed already, and in between a page would read the state of another one as its own.
 */
import { useSyncExternalStore } from 'react'
import { navigate } from 'wouter/use-hash-location'

const WHEN = ['popstate', 'hashchange']
const watch = (tell: () => void) => {
  for (const e of WHEN) addEventListener(e, tell)
  return () => {
    for (const e of WHEN) removeEventListener(e, tell)
  }
}
const now = () => `/${location.hash.replace(/^#?\/?/, '')}`

export const useAddress = Object.assign(
  (): [string, typeof navigate] => [useSyncExternalStore(watch, now), navigate],
  { hrefs: (href: string) => `#${href}` },
)
