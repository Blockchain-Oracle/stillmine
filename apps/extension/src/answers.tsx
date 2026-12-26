/**
 * The small window that a site's request opens. It leads from one request to the next, each on the page the wallet has
 * for it, and closes when nobody waits anymore.
 */
import { walletId } from '@stillmine/core/wallet'
import { useAroundWallet, useWallet } from '@stillmine/ui/wallet'
import { useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { connected, isOpen, leaves, now, tidy, type Waiting } from './sites/kept.ts'
import { near } from './sites/near.ts'

/** Between two looks at whether the pages that wait are still there. Also while the wallet is locked. */
const LOOK = 2_000
/** Whoever waits, the longest first. Missing until it has been read. */
function useWaiting() {
  const [is, setIs] = useState<Waiting[]>()
  useEffect(() => {
    const read = () => void now().then((n) => setIs(n.waiting.filter(isOpen)))
    read()
    chrome.storage.session.onChanged.addListener(read)
    const looks = setInterval(() => void tidy().then(read), LOOK)
    return () => {
      chrome.storage.session.onChanged.removeListener(read)
      clearInterval(looks)
    }
  }, [])
  return is
}

export function Answers() {
  const { wallet } = useAroundWallet()
  const { phase, wallet: saved, wallets, sites } = useWallet()
  const [at, go] = useLocation()
  const waiting = useWaiting()
  /** The site that's on screen. */
  const [shown, setShown] = useState<string>()
  /** The one whose page was really opened, so that leaving it means something. */
  const [came, setCame] = useState<string>()
  const id = saved && walletId(saved)
  const next = waiting?.[0]
  const open = phase === 'open' && !!saved

  const done = !!waiting && !next && !shown
  useEffect(() => {
    if (done) void leaves().then((can) => can && window.close())
  }, [done])

  // The next one, with the wallet it's for.
  useEffect(() => {
    if (!open || shown || !next) return
    void (async () => {
      const c = (await connected())[next.origin]
      const on = next.paper?.network
      const its = c
        ? wallets.find((w) => w.owner === c.owner && w.network === c.network)
        : on && saved.network !== on && wallets.find((w) => w.network === on)
      if (its && walletId(its) !== id) return void (await wallet.pick(its, { once: true }))
      setShown(next.site)
    })()
  }, [open, shown, next, wallets, saved?.network, id, wallet])

  // Again when they pick another of their wallets for it.
  useEffect(() => {
    if (!open || !shown || !id) return
    void wallet.meetSite(shown).then(() => {
      go(`/sites/${shown}`, { replace: true })
      setCame(shown)
    })
  }, [open, shown, id, wallet, go])

  const { yes } = sites ?? {}
  const s = sites?.all?.find((x) => x.id === shown)
  /** They've seen how it ended, or there's nothing left to say. */
  const left = !!shown && came === shown && at === '/'
  const quiet = s?.at === 'gone' || (s?.at === 'here' && !s.asks.length && !yes)
  useEffect(() => {
    if (!shown || !(left || quiet)) return
    void (async () => {
      // A request they've turned their back on is one they don't want.
      if (left)
        for (const w of (await now()).waiting.filter((w) => w.site === shown))
          await near.answer('testnet', w.site, w.ask, { no: 'refused' }).catch(() => undefined)
      setShown(undefined)
    })()
  }, [shown, left, quiet])

  // It went well, and they're back at the site already: it shows them the rest.
  const well = yes?.end === 'landed'
  useEffect(() => {
    if (!well) return
    const away = () => wallet.seenYes()
    if (!document.hasFocus()) return away()
    window.addEventListener('blur', away)
    return () => window.removeEventListener('blur', away)
  }, [well, wallet])
  return null
}
