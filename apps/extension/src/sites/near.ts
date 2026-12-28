/** The sites in this browser, for the wallet's engine. It asks how each of them stands, and tells them what was decided. */
import type { AtSite, Nearby, SiteAnswer, SiteAsk, SiteWho } from '@stillmine/core/server'
import {
  answer,
  change,
  connect,
  connected,
  isOpen,
  isSame,
  isThere,
  now,
  type Signed,
  tidy,
  turnDown,
  type Waiting,
  without,
} from './kept.ts'
import { type Answer, no, OTHER_ADDRESS, REFUSED } from './talk.ts'

/** Between two looks at whether a page that waits is still open. */
const LOOK = 2_000

/** The browser says where it is, so what it says and what it is are the same. */
export const whoIs = (origin: string, icon: string | undefined): SiteWho => {
  const { host } = new URL(origin)
  return { name: '', says: host, real: host, ...(icon && { logo: icon }) }
}

const ELSEWHERE = no('asked', 'Stillmine is on the other Stellar network. Nothing was shared.')
const CANT = no('asked', 'Stillmine doesn’t sign this kind of transaction.')
const REJECTED = no('outside', 'Stellar didn’t accept this transaction.')

/** Something changed, or it's time to look whether the pages are still there. */
const moved = (signal?: AbortSignal) =>
  new Promise<'changed' | 'time'>((done, stopped) => {
    const end = (how: 'changed' | 'time') => () => {
      chrome.storage.onChanged.removeListener(changed)
      clearTimeout(id)
      signal?.removeEventListener('abort', stop)
      done(how)
    }
    const changed = end('changed')
    const id = setTimeout(end('time'), LOOK)
    const stop = () => [end('time')(), stopped(signal?.reason)]
    chrome.storage.onChanged.addListener(changed)
    signal?.addEventListener('abort', stop)
  })

const wants = (w: Waiting): SiteAsk[] =>
  w.paper ? [{ id: w.ask, envelope: w.paper.envelope, sends: w.paper.sends, until: w.until }] : []

async function stands(site: string, signed: Signed): Promise<AtSite<SiteAsk>> {
  const [n, all] = await Promise.all([now(), connected()])
  const waiting = n.waiting.filter((w) => w.site === site && isOpen(w))
  const [origin, c] = Object.entries(all).find(([, c]) => c.site === site) ?? []
  const [one] = waiting
  if (origin && c)
    return {
      at: 'here',
      who: whoIs(origin, c.icon ?? one?.icon),
      owner: c.owner,
      asks: waiting.flatMap(wants),
    }
  if (!one) return { at: 'gone' }
  const met = n.met[site]
  if (!met || waiting.every((w) => !w.paper?.network || w.paper.network === met.network))
    return { at: 'asks', who: whoIs(one.origin, one.icon) }
  await turnDown((w) => waiting.some(isSame(w)), ELSEWHERE, signed)
  return { at: 'no', why: 'network', who: whoIs(one.origin, one.icon) }
}

/** What this page has said about each, so that only news is told. */
const said = new Map<string, { seen: number; as: string }>()
function numbered(id: string, s: AtSite<SiteAsk>) {
  const as = JSON.stringify(s)
  const was = said.get(id)
  const is = was?.as === as ? was : { as, seen: (was?.seen ?? 0) + 1 }
  said.set(id, is)
  return { ...s, id, seen: is.seen }
}

export const sitesHere = (signed: Signed): Nearby => ({
  async meet(network, site, owner) {
    await change((n) => ({ ...n, met: { ...n.met, [site]: { network, owner } } }))
  },
  async look(_, ids, signal) {
    for (;;) {
      const all = await Promise.all(ids.map(async ({ id }) => numbered(id, await stands(id, signed))))
      if (all.some((s, i) => s.seen !== ids[i]?.seen)) return all
      if ((await moved(signal)) === 'changed') continue
      await tidy((w) => ids.some(({ id }) => id === w.site))
    }
  },
  async decide(_, site, yes) {
    const n = await now()
    const waiting = n.waiting.filter((w) => w.site === site)
    const met = n.met[site]
    if (!yes || !met || !waiting.length) {
      await turnDown((w) => w.site === site, REFUSED, signed)
      return waiting.length > 0 && !yes
    }
    const { owner, network } = met
    // It only counts if somebody is there to hear it. A page that asks for a signature hears of the address with that.
    const only = waiting.filter((w) => !w.paper)
    const heard = await Promise.all(only.map((w) => answer(w, { address: owner }).catch(() => true)))
    const papers = waiting.filter((w) => w.paper)
    if (!papers.length && !heard.some(Boolean)) {
      await change((n) => without(n, waiting))
      return false
    }
    const { origin = '', icon } = waiting[0] ?? {}
    const c = { site, owner, network, at: Date.now(), ...(icon && { icon }) }
    await connect((all) => ({ ...all, [origin]: c }))
    const others = papers.filter((w) => w.paper?.address && w.paper.address !== owner)
    await change((n) => without(n, only))
    await turnDown((w) => others.some(isSame(w)), OTHER_ADDRESS, signed)
    return true
  },
  async waits(site, ask) {
    const its = isSame({ site, ask })
    const w = (await now()).waiting.find(its)
    if (!w || !(await isThere(w))) return false
    // In turn with whoever says no to it, so one of the two is first.
    return (await change((n) => n)).waiting.some(its)
  },
  async answer(_, site, ask, a) {
    const its = isSame({ site, ask })
    if ('no' in a) return (await turnDown(its, a.no === 'refused' ? REFUSED : CANT, signed)) > 0
    const w = (await now()).waiting.find(its)
    if (!w) return false
    const owner = (await connected())[w.origin]?.owner ?? ''
    const got = await answer(w, inWords(a, owner))
    await change((n) => without(n, [w]))
    return got
  },
  async end(_, site) {
    await connect((all) => Object.fromEntries(Object.entries(all).filter(([, c]) => c.site !== site)))
    await turnDown((w) => w.site === site, REFUSED, signed, { leaves: true })
  },
})

function inWords(a: Exclude<SiteAnswer, { no: unknown }>, owner: string): Answer {
  if ('landed' in a && !a.landed) return REJECTED
  return { signedTxXdr: a.envelope ?? '', signerAddress: owner }
}
