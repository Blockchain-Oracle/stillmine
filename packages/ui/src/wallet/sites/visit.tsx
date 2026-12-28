/** An address that's open for other sites, as the one row that says so. The same on Home, in Settings and beside a site. */
import { plural, t } from '@lingui/core/macro'
import { ltr } from '@stillmine/core/say'
import type { SiteWho } from '@stillmine/core/server'
import { isNear, type SiteNow, type YesNow } from '@stillmine/core/wallet'
import { useEffect } from 'react'
import { LOADED, useAroundWallet, useHealth, useNow, useWallet } from '../bindings.tsx'
import { initial } from '../face.tsx'
import { useBack } from '../frame.tsx'
import type { Need } from '../need.tsx'
import { SiteLogo } from './logo.tsx'

/** Its web address leads, because its name is only what it says about itself. Checked before claimed. */
const called = (w: SiteWho) => w.real || w.says || w.name || t`Unnamed site`
/**
 * As it's shown. A long one breaks before its dots and is never cut: whose it is stands at its end, and that's the part a
 * fake one hopes nobody sees.
 */
export const siteName = (w: SiteWho) => ltr(called(w).replaceAll('.', '\u200b.'))
/** In a window that only opened for this, there's nothing to go back to: it's yes or no. */
export function useSiteBack(): (() => void) | undefined {
  const { extension } = useAroundWallet()
  const back = useBack('/sites')
  return extension?.place === 'asks' ? undefined : back
}
/** Between us and most sites is our server. One in this same browser is asked directly. */
export const unreached = (site: string) =>
  isNear(site) ? t`Couldn’t reach the site. Try again.` : t`Couldn’t reach our server. Try again.`
/** One letter, for the round mark in front of it. */
export const siteLetter = (w: SiteWho) => initial(called(w)) ?? ''

const MINUTE = 60_000
/** "Closes by itself in 7 minutes". Without a time, nobody has said yet. */
export const closes = (left: number | undefined) => {
  if (left === undefined) return t`It closes by itself`
  // It's closed within half a minute of its ten, and "11" would only make them wonder.
  const minutes = Math.max(1, Math.round(left / MINUTE))
  return left < MINUTE
    ? t`Closes in less than a minute`
    : plural(minutes, { one: 'Closes by itself in # minute', other: 'Closes by itself in # minutes' })
}
/**
 * It was last read as open, and that's this device's own doing: it still is, or it closed since. Anything else was done
 * on another device of theirs.
 */
export function useOurs(): boolean {
  const { sites } = useWallet()
  const { data: h, dataUpdatedAt } = useHealth(false)
  // One from the last time they were here has probably closed since.
  return !!h?.visit && (!!sites?.visit || dataUpdatedAt < Math.max(LOADED, sites?.shut ?? 0))
}
export function useVisit(): Need | undefined {
  const { wallet } = useAroundWallet()
  const { sites } = useWallet()
  const { data: h, dataUpdatedAt, isError, isPaused } = useHealth(false)
  const now = useNow(5_000)
  // Closed, and the wallet is being read again. The row stays until then, so it goes as the light comes on.
  const over = !!h?.visit && dataUpdatedAt < (sites?.shut ?? 0) && !isError && !isPaused
  // Not every page reads the address by itself, and this would say so for ever on one that doesn't.
  useHealth(over)
  const v = sites?.visit ?? (over ? { closing: true as const } : undefined)
  if (!v) return undefined
  return {
    id: 'visit',
    title: t`Open for other sites`,
    text: v.closing
      ? t`Closing it`
      : v.stuck
        ? t`It’s still open. Try again.`
        : closes(v.until && v.until - now),
    ...{ does: t`Close now`, go: () => void wallet.closeVisit(), busy: !!v.closing },
  }
}

/** The first site that waits for an answer. */
export const asking = (all: readonly SiteNow[] = []) =>
  all.find((s): s is Extract<SiteNow, { at: 'here' }> => s.at === 'here' && s.asks.length > 0)

/** What a site asked for, or what came of it, while they're on another page. */
export function useSiteNeed(): Need | undefined {
  const { sites } = useWallet()
  const yes = sites?.yes
  if (yes) {
    const mark = <SiteLogo of={yes.who} size={36} />
    return { ...{ id: `yes ${yes.site}`, go: `/sites/${yes.site}`, mark }, ...saysYes(yes) }
  }
  const s = asking(sites?.all)
  return (
    s && {
      ...{ id: `asks ${s.id}`, go: `/sites/${s.id}`, mark: <SiteLogo of={s.who} size={36} /> },
      title: t`${siteName(s.who)} asks for something`,
      text: t`See what it wants`,
    }
  )
}
function saysYes(y: YesNow): Pick<Need, 'title' | 'text'> {
  const site = siteName(y.who)
  if (y.end === 'landed') return { title: t`Done on ${site}`, text: t`See it` }
  // It still can, for as long as the address is open.
  if (y.end === 'waiting') return { title: t`${site} hasn’t sent it yet`, text: t`See it` }
  if (y.end || y.no || y.stopped) return { title: t`It didn’t go through`, text: t`See what happened` }
  return {
    title: t`Approving it for ${site}`,
    text: y.step === 'landing' ? t`It finishes by itself` : t`Keep this open`,
  }
}

/** They're on the site, in another tab. This one's name says that something waits here. */
export function useWaitingTitle() {
  const s = asking(useWallet().sites?.all)
  const site = s && called(s.who)
  useEffect(() => {
    if (!site) return
    const before = document.title
    document.title = t`${site} asks for something`
    return () => {
      document.title = before
    }
  }, [site])
}
