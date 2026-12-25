/**
 * Links that open the wallet. One lets a new device in: it's a key, so it leaves the address bar as soon as it's read.
 * One asks for money: that's no secret, and it's why somebody came, so it's kept until they've answered it.
 */
import { WEB } from '@stillmine/core/config'
import { type Link, readLink } from '@stillmine/core/people/links'
import { useSyncExternalStore } from 'react'

const START = '#add='
/** The extension's pages have no website of their own to link to. */
const onWeb = typeof window !== 'undefined' && window.location.protocol.startsWith('http')
export const site = onWeb ? window.location.origin : new URL(WEB).origin
export const linkFor = (pairing: string) => `${site}/app${START}${pairing}`

/** `later`: it waits on Home as one row, and doesn't come up by itself. */
export interface Asked {
  link: Link
  later?: boolean
}

const KEPT = 'stillmine-asked'
/** Time to make a wallet and put money in it. After that they've forgotten it too. */
const KEEP = 86_400_000
let device: string | undefined
let money = kept()
/** What the address bar held when it was answered. Going back to that page doesn't ask again. */
let answered: string | undefined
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
function kept(): Asked | undefined {
  try {
    const { link, at } = JSON.parse(localStorage.getItem(KEPT) ?? '{}')
    return link && Date.now() - at < KEEP ? { link, later: true } : undefined
  } catch {
    // Unreadable is the same as none.
    return undefined
  }
}
/** Somebody asks for money. It waits here until the wallet is open and nothing else is being approved. */
export function openAsk(link: Link) {
  money = { link }
  // One we can't pay is only worth saying once.
  if (link.kind === 'ask') localStorage.setItem(KEPT, JSON.stringify({ link, at: Date.now() }))
  tell()
}
/** They want to pay it, and can't yet. */
export function putOff() {
  if (money) money = { ...money, later: true }
  tell()
}
/** They're paying it, or they won't. */
export function closeAsk() {
  money = undefined
  localStorage.removeItem(KEPT)
  const { hash, pathname, search } = window.location
  if (hash) {
    answered = hash
    window.history.replaceState(window.history.state, '', pathname + search)
  }
  tell()
}

const fromBar = () => {
  const { hash, pathname, search } = window.location
  if (openLink(hash)) return window.history.replaceState(window.history.state, '', pathname + search)
  if (hash === answered) return
  // Read the same way as a scanned one, so there's one set of rules. It stays in the bar: an app's own browser hands
  // its address to the real one, and the payment goes with it.
  const link = hash.length > 1 ? readLink(`${window.location.origin}/${hash}`) : undefined
  if (link) openAsk(link)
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

/** Part of a page's address that may have anything in it. The router may have read it already. */
export function plain(part: string): string {
  try {
    return decodeURIComponent(part)
  } catch {
    return part
  }
}
