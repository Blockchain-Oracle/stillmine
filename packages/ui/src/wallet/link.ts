/** The link that lets a new device in. It holds a secret, so it leaves the address bar as soon as it's read. */
import { WEB } from '@stillmine/core/config'
import { useSyncExternalStore } from 'react'

const START = '#add='
/** The extension's pages have no website of their own to link to. */
const onWeb = typeof window !== 'undefined' && window.location.protocol.startsWith('http')
const site = onWeb ? window.location.origin : new URL(WEB).origin
export const ROB = `${site}/rob`
export const linkFor = (pairing: string) => `${site}/app${START}${pairing}`
let now: string | undefined
const watchers = new Set<() => void>()

/** True if that was one. */
export function openLink(text: string): boolean {
  const at = text.indexOf(START)
  if (at < 0) return false
  now = text.slice(at + START.length).trim()
  for (const w of watchers) w()
  return true
}
export function closeLink() {
  now = undefined
  for (const w of watchers) w()
}

const fromBar = () => {
  if (openLink(window.location.hash))
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
}
if (typeof window !== 'undefined') {
  fromBar()
  window.addEventListener('hashchange', fromBar)
}

export const useLink = () =>
  useSyncExternalStore(
    (f) => {
      watchers.add(f)
      return () => watchers.delete(f)
    },
    () => now,
  )
