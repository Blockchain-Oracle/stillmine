/**
 * The sites in this browser: which may see an address, and what they're waiting for. The background writes down what's
 * asked, the wallet's pages answer it, and either can be gone at any moment. So nothing is only in somebody's memory.
 */
import type { NetworkId } from '@stillmine/core/config'
import { NEAR } from '@stillmine/core/wallet/near'
import { type Answer, LISTENS, type ToPage, UNSURE } from './talk.ts'

/** An address that a site may see, until they disconnect it. By the site's web address, which the browser vouches for. */
export interface Connected {
  site: string
  owner: string
  network: NetworkId
  at: number
  icon?: string
}
/** One question that somebody has to answer. */
export interface Waiting {
  site: string
  /** Never the same twice, not even after a restart: what was signed is remembered by it. */
  ask: number
  origin: string
  /** Where the answer goes: this page, and not the next one in the same tab. */
  tab: number
  page: string
  id: string
  until: number
  icon?: string
  /** Missing when it only asks for the address. */
  paper?: { envelope: string; sends: boolean; network?: NetworkId; address?: string }
}
interface Now {
  waiting: Waiting[]
  /** Which address each site that isn't connected yet is about to be shown. */
  met: Record<string, { owner: string; network: NetworkId }>
  /** The window they're answered in. */
  window?: number
}
const NOBODY: Now = { waiting: [], met: {} }

/** How long a site may wait for somebody to decide. */
export const PATIENCE = 600_000
/** More than this from one site at a time is no use to anybody. */
export const MOST = 5
/** And from all of them, so that one can't fill up the place that they share. */
export const ALL = 20

const { local, session } = chrome.storage
export const connected = async (): Promise<Record<string, Connected>> =>
  (await local.get<{ sites?: Record<string, Connected> }>('sites')).sites ?? {}
export const now = async (): Promise<Now> => {
  const { now } = await session.get<{ now?: Now }>('now')
  // One whose time is up can't be answered anymore, but an answer that's on its way still gets there.
  const over = Date.now() - LISTENS + 10_000
  return now ? { ...now, waiting: now.waiting.filter((w) => w.until > over) } : NOBODY
}
/** Can somebody still decide about it? */
export const isOpen = (w: Waiting) => w.until > Date.now()

/** One at a time, whoever changes it: the background, or any window of the wallet. */
const turn = <T>(work: () => Promise<T>): Promise<T> => navigator.locks.request('stillmine-near', work)
export const change = (f: (n: Now) => Now | Promise<Now>) =>
  turn(async () => {
    const next = await f(await now())
    await session.set({ now: next })
    return next
  })
export const connect = (f: (all: Record<string, Connected>) => Record<string, Connected>) =>
  turn(async () => local.set({ sites: f(await connected()) }))

export const newSite = () => `${NEAR}${crypto.randomUUID()}`
let last = 0
export const newAsk = () => {
  last = Math.max(Date.now(), last + 1)
  return last
}

export const without = (n: Now, gone: readonly Waiting[]): Now => {
  const waiting = n.waiting.filter((w) => !gone.some((g) => g.ask === w.ask))
  return {
    ...{ ...n, waiting },
    met: Object.fromEntries(Object.entries(n.met).filter(([site]) => waiting.some((w) => w.site === site))),
  }
}

/** The window is about to close. `false`: somebody has just asked for something. Whoever asks next gets a new window. */
export async function leaves(): Promise<boolean> {
  let can = false
  await change((n) => {
    can = !n.waiting.some(isOpen)
    const { window: _, ...rest } = n
    return can ? rest : n
  })
  return can
}

/** A site is about to bring the window to the front. Whatever they press at that moment wasn't meant for it. */
export const raise = () => session.set({ raised: Date.now() })
export function onRaised(f: () => void) {
  const heard = (c: object) => 'raised' in c && f()
  session.onChanged.addListener(heard)
  return () => session.onChanged.removeListener(heard)
}

/** The page has been closed, or has gone somewhere else. The browser says it like this, and in no other way. */
const isGone = (e: unknown) => /receiving end does not exist|no tab with id|no document/i.test(String(e))
/** A page that's busy is silent for a while. One that the browser has frozen, to have it back at once, is silent for good. */
const SILENT = 1_500
/** `page`: only to that one, and not to whatever is in the tab now. `silent`: it can't be told whether it got there. */
async function say(w: Waiting, m: ToPage, page?: string): Promise<boolean | 'silent'> {
  let late: ReturnType<typeof setTimeout> | undefined
  const silence = new Promise<'silent'>((done) => {
    late = setTimeout(() => done('silent'), SILENT)
  })
  try {
    const { tabs } = chrome
    const said = page ? tabs.sendMessage(w.tab, m, { documentId: page }) : tabs.sendMessage(w.tab, m)
    return await Promise.race([said.then((is) => is === true), silence])
  } catch (e) {
    if (isGone(e)) return false
    throw e
  } finally {
    clearTimeout(late)
  }
}
/** `false`: nobody was waiting for it anymore. Fails if it can't be told whether it got there. */
export async function answer(w: Waiting, is: Answer): Promise<boolean> {
  const got = await say(w, { kind: 'answer', id: w.id, is }, w.page)
  if (got === 'silent') throw new Error('The page says nothing.')
  return got
}
export async function isThere(w: Waiting): Promise<boolean> {
  const m: ToPage = { kind: 'there', id: w.id }
  const its = await say(w, m, w.page).catch(() => true)
  if (its !== 'silent') return its
  // If something else in its tab does answer, or nothing of ours is there, then it's the frozen one.
  return (await say(w, m).catch(() => true)) !== false
}
/** Lets go of those whose page is gone. */
export async function tidy(which: (w: Waiting) => boolean = () => true) {
  const waiting = (await now()).waiting.filter(which)
  const there = await Promise.all(waiting.map(isThere))
  const gone = waiting.filter((_, i) => !there[i])
  if (gone.length) await change((n) => without(n, gone))
}

/** What the wallets of this browser have signed for sites. Missing if that can't be read. */
export type Signed = () => Promise<readonly Pick<Waiting, 'site' | 'ask'>[] | undefined>
export const isSame = (a: Pick<Waiting, 'site' | 'ask'>) => (b: Pick<Waiting, 'site' | 'ask'>) =>
  a.site === b.site && a.ask === b.ask
/**
 * Every no goes through here. Whoever signs writes that down first, and then looks whether anybody still waits. This
 * takes its turn between the two, and only talks to the page when it's settled. So what was turned down is never sent,
 * and what was signed isn't turned down: it belongs to the site, and a window of the wallet says how it ended.
 * `leaves`: nobody will tell this site anything anymore, so it hears that it has to look.
 */
export async function turnDown(
  which: (w: Waiting) => boolean,
  is: Answer,
  signed: Signed,
  { leaves = false } = {},
): Promise<number> {
  let told: [Waiting, Answer][] = []
  await change(async (n) => {
    const its = n.waiting.filter(which)
    const all = its.some((w) => w.paper) ? await signed() : []
    const may = (w: Waiting) => !all || all.some(isSame(w))
    const gone = its.filter((w) => leaves || !all || !may(w))
    told = gone.map((w) => [w, w.paper?.sends && may(w) ? UNSURE : is])
    return without(n, gone)
  })
  await Promise.all(told.map(([w, is]) => answer(w, is).catch(() => false)))
  return told.length
}
