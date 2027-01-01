/**
 * Links that open the wallet. One lets a new device in: it's a key, so it leaves the address bar as soon as it's read.
 * One asks for money: that's no secret, and it's why somebody came, so it's kept until they've answered it. One brings
 * money: whoever has it has the money, so it's kept only until that's in a wallet, and never longer than a day.
 */
import { WALLET, WEB } from '@stillmine/core/config/links'
import { type Link, readLink } from '@stillmine/core/people/links'
import type { Held } from '@stillmine/core/send/link'
import { useSyncExternalStore } from 'react'

const START = '#add='
/** The extension's pages have no website of their own to link to. */
export const onWeb = typeof window !== 'undefined' && window.location.protocol.startsWith('http')
const here = onWeb ? window.location.origin : WALLET
/** Where a link for somebody else stands: on our website, which our phone app knows too. */
export const site = here === WALLET ? new URL(WEB).origin : here
/** The wallet's own pages on the web. On somebody's own computer they stand beside the website's. */
export const home = here === WALLET ? WALLET : `${here}/app`
export const linkFor = (pairing: string) => `${site}/app${START}${pairing}`

/** `later`: it waits on Home as one row, and doesn't come up by itself. */
export interface Asked {
  link: Link
  /** The money it brings, as Stellar last showed it. */
  held?: Held
  later?: boolean
  /** They said "Not now" on this page, so it isn't the first thing somebody without a wallet sees. */
  aside?: boolean
  /** Nothing is behind it any more, so only the page that's open still knows it. */
  spent?: boolean
  /** When it was opened, or last looked at. */
  at: number
}

const KEPT = 'stillmine-asked'
/** Time to make a wallet and put money in it. After that they've forgotten it too. */
const KEEP = 86_400_000
let device: string | undefined
/** More than one can wait: each is money, and opening the next one may not lose it. The first is the one on screen. */
let asks = kept()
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
function kept(): Asked[] {
  try {
    const all = JSON.parse(localStorage.getItem(KEPT) ?? '[]') as Asked[]
    return all.filter((a) => a.link && Date.now() - a.at < KEEP).map((a) => ({ ...a, later: true }))
  } catch {
    // Unreadable is the same as none.
    return []
  }
}
function change(next: Asked[]) {
  asks = next
  // One that's no use is only worth saying once.
  const keep = next.filter((a) => a.link.kind !== 'no' && !a.spent)
  if (keep.length)
    localStorage.setItem(KEPT, JSON.stringify(keep.map(({ link, held, at }) => ({ link, held, at }))))
  else localStorage.removeItem(KEPT)
  tell()
}
const front = (): Asked | undefined => asks.find((a) => !a.later) ?? asks[0]
const isTake = (a: Asked, text: string) => a.link.kind === 'take' && a.link.text === text
/** Addresses behind links that this page emptied into the wallet. */
export const emptied = new Set<string>()
/** Somebody asks for money, or sent some. It waits here until the wallet is open and nothing else is being approved. */
export function openAsk(link: Link) {
  const same = (a: Asked) => link.kind === 'take' && isTake(a, link.text)
  const held = asks.find(same)?.held
  // What they were sent waits its turn. Of what they were asked to pay, only the last one counts.
  const others = asks.filter((a) => !a.spent && !same(a) && (a.link.kind === 'take' || link.kind === 'take'))
  change([
    { link, at: Date.now(), ...(held && { held }) },
    ...others.filter((a) => a.link.kind !== 'no').map((a) => ({ ...a, later: true })),
  ])
}
/** What's behind it has been read. One that's over is shown once, and doesn't wait on Home. */
export function saw(text: string, held: Held) {
  const before = asks.find((a) => isTake(a, text))
  if (!before || (before.held?.state === held.state && before.held.amount === held.amount)) return
  const now = { ...before, held, at: Date.now(), ...(held.state !== 'open' && { spent: true }) }
  change(asks.map((a) => (a === before ? now : a)))
}
/** They want it, and not now. The next one that waits gets its turn on Home. */
export function putOff() {
  const now = front()
  if (now) change([...asks.filter((a) => a !== now), { ...now, later: true, aside: true }])
}
/** None at all, for a page that starts with nothing on it. */
export const closeAll = () => change([])
/** They're paying it, or they won't. */
export function closeAsk() {
  const now = front()
  leaveBar()
  change(asks.filter((a) => a !== now))
}
/** Its money is somewhere else now: off this device. If its page is still open, that can say what came of it. */
export function wipe(text: string) {
  if (onWeb && plain(window.location.hash).includes(text)) leaveBar()
  const shown = front()
  change(
    asks.flatMap((a) => (!isTake(a, text) ? [a] : a === shown && !a.aside ? [{ ...a, spent: true }] : [])),
  )
}
function leaveBar() {
  if (!onWeb) return
  const { hash, pathname, search } = window.location
  if (!hash) return
  answered = hash
  window.history.replaceState(window.history.state, '', pathname + search)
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
  // The extension keeps the page it's on in there.
  if (onWeb) {
    fromBar()
    window.addEventListener('hashchange', fromBar)
  }
  // Another window opened one, or emptied one. What's on this window's screen stays there.
  window.addEventListener('storage', ({ key }) => {
    if (key !== KEPT) return
    const same = (a: Asked, b: Asked) =>
      b.link.kind === 'take' ? isTake(a, b.link.text) : a.link.kind === 'ask'
    const here = asks.filter((a) => !a.later)
    const others = kept().filter((b) => !here.some((a) => same(a, b)))
    asks = [...here, ...others.map((b) => asks.find((a) => same(a, b)) ?? b)]
    tell()
  })
}

const watch = (f: () => void) => {
  watchers.add(f)
  return () => watchers.delete(f)
}
export const useLink = () => useSyncExternalStore(watch, () => device)
export const useAsked = () => useSyncExternalStore(watch, front)
/** How many wait after that one. */
export const useMore = () => useSyncExternalStore(watch, () => Math.max(asks.length - 1, 0))

/**
 * Whether they're about to approve something on this page, or just did. A link from outside never comes over that: it
 * waits until they leave. A receipt can bring money back, with the passkey.
 */
export const approves = (at: string) =>
  ['/send/check', '/swap/check', '/earn/collect'].includes(at) ||
  /^\/(earn\/.+\/check|item\/.+\/allow)$/.test(at) ||
  // Another wallet may be asking them right now, or another site.
  /^\/(add\/from|(payment|(send|swap)\/on|sites|activity)\/.)/.test(at)

/** Part of a page's address that may have anything in it. The router may have read it already. */
export function plain(part: string): string {
  try {
    return decodeURIComponent(part)
  } catch {
    return part
  }
}
