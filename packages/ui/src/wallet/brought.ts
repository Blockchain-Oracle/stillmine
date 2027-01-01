/**
 * What this browser kept for the wallet while that was at stillmine.xyz/app. To a browser the wallet's own address is
 * another place, so it's brought over once. A small page at the old one hands it out, to this address and nobody else
 * (`moved.html`, scripts/moved.ts). What's here already stays as it is.
 *
 * It asks nothing of the wallet's own code, which begins only after this and is large.
 */
import { WEB } from '@stillmine/core/config/links'
import type { Action } from '@stillmine/core/flow'
import type { Kept, Saved } from '@stillmine/core/wallet'
import { createStore, get, set, update } from 'idb-keyval'
import { KEPT_IN } from './kept-in.ts'

const BEFORE = new URL(WEB).origin
const STATE = 'stillmine-brought'
/** Both come from the same server as this page. Somebody without a connection isn't kept waiting for it. */
const PATIENCE = 4_000

/** As `walletId` has it. */
const idOf = (w: Pick<Saved, 'network' | 'owner'>) => `${w.network} ${w.owner}`

interface Answer {
  kept?: [name: string, entries: [key: string, value: unknown][]][]
  says?: [key: string, value: string][]
  why?: string
}

/** Nothing of either is lost. What's on screen and what's running is what this address says. */
export function together(here: Kept | undefined, before: Kept): Kept {
  if (!here?.wallets.length && !here?.making) return before
  const has = new Set(here.wallets.map(idOf))
  const knows = new Set(here.people?.map((p) => `${p.network} ${p.address}`))
  return {
    ...before,
    ...here,
    wallets: [...here.wallets, ...before.wallets.filter((w) => !has.has(idOf(w)))],
    people: [
      ...(here.people ?? []),
      ...(before.people ?? []).filter((p) => !knows.has(`${p.network} ${p.address}`)),
    ],
    changes: { ...before.changes, ...here.changes },
    sites: { ...before.sites, ...here.sites },
    visits: { ...before.visits, ...here.visits },
    given: { ...before.given, ...here.given },
  }
}

const inTime = <T>(it: Promise<T>) =>
  Promise.race([it, new Promise<never>((_, no) => setTimeout(() => no(new Error('No answer')), PATIENCE))])

/** Asks the page at our old address. `over`: it may let go of what it had. */
async function asks(over = false): Promise<Answer> {
  const f = document.createElement('iframe')
  f.src = `${BEFORE}/moved.html`
  f.hidden = true
  f.title = ''
  f.setAttribute('aria-hidden', 'true')
  let ready = (_: MessageEvent) => {}
  try {
    const to = await inTime(
      new Promise<Window>((done) => {
        ready = (e) => {
          if (e.origin === BEFORE && e.source === f.contentWindow) done(f.contentWindow as Window)
        }
        window.addEventListener('message', ready)
        document.body.append(f)
      }),
    )
    const answer = await inTime(
      new Promise<Answer>((done) => {
        const { port1, port2 } = new MessageChannel()
        port1.onmessage = (e: MessageEvent<Answer>) => done(e.data)
        to.postMessage({ stores: KEPT_IN, over }, BEFORE, [port2])
      }),
    )
    if (answer.why) throw new Error(answer.why)
    return answer
  } finally {
    window.removeEventListener('message', ready)
    f.remove()
  }
}

/** True when something came that the page has to begin with. Never throws: without an answer, the next visit asks again. */
export async function brings(): Promise<boolean> {
  try {
    const [wallet, actions] = [createStore(...KEPT_IN[0]), createStore(...KEPT_IN[1])]
    const read = () => get<Kept>('wallet', wallet)
    const state = localStorage.getItem(STATE)
    if (state === 'done') return false
    if (state === 'here') {
      // It was still here on a later visit, so the old one may go.
      if (await read()) await asks(true)
      localStorage.setItem(STATE, 'done')
      return false
    }
    const { kept = [], says = [] } = await asks()
    const [theirs, runs] = KEPT_IN.map(([name]) => kept.find(([n]) => n === name)?.[1] ?? [])
    const before = theirs?.find(([key]) => key === 'wallet')?.[1] as Kept | undefined
    if (before) {
      await set('wallet', together(await read(), before), wallet)
      const has = new Set((await read())?.wallets.map(idOf))
      if (before.wallets.some((w) => !has.has(idOf(w)))) throw new Error('Not all of it is here')
    }
    for (const [id, action] of runs ?? [])
      await update<Action>(id, (here) => here ?? (action as Action), actions)
    const news = says.filter(([key]) => key.startsWith('stillmine') && localStorage.getItem(key) === null)
    for (const [key, value] of news) localStorage.setItem(key, value)
    localStorage.setItem(STATE, before || runs?.length ? 'here' : 'done')
    return !!before || news.length > 0
  } catch {
    return false
  }
}
