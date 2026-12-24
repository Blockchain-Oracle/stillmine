/**
 * Links that open the wallet: one lets a new device in, one asks for money. What's inside is only for this device, so it
 * leaves the address bar as soon as it's read.
 */
import { WEB } from '@stillmine/core/config'
import { type Link, readLink } from '@stillmine/core/people/links'
import { useSyncExternalStore } from 'react'

const START = '#add='
/** The extension's pages have no website of their own to link to. */
const onWeb = typeof window !== 'undefined' && window.location.protocol.startsWith('http')
export const site = onWeb ? window.location.origin : new URL(WEB).origin
export const ROB = `${site}/rob`
export const linkFor = (pairing: string) => `${site}/app${START}${pairing}`

let device: string | undefined
let money: Link | undefined
const watchers = new Set<() => void>()
const tell = () => {
  for (const w of watchers) w()
}

/** True if that was a link from another device. */
export function openLink(text: string): boolean {
  const at = text.indexOf(START)
  if (at < 0) return false
  device = text.slice(at + START.length).trim()
  tell()
  return true
}
export function closeLink() {
  device = undefined
  tell()
}
/** Somebody asks for money. It waits here until the wallet is open and nothing else is being approved. */
export function openAsk(link: Link | undefined) {
  money = link
  tell()
}

const fromBar = () => {
  const { hash, pathname, search } = window.location
  if (!openLink(hash)) {
    // Read the same way as a scanned one, so there's one set of rules.
    const link = hash.length > 1 ? readLink(`${window.location.origin}/${hash}`) : undefined
    if (!link) return
    openAsk(link)
  }
  window.history.replaceState(window.history.state, '', pathname + search)
}
if (typeof window !== 'undefined') {
  fromBar()
  window.addEventListener('hashchange', fromBar)
}

const watch = (f: () => void) => {
  watchers.add(f)
  return () => watchers.delete(f)
}
export const useLink = () => useSyncExternalStore(watch, () => device)
export const useAsked = () => useSyncExternalStore(watch, () => money)
