/**
 * Where something from outside leads: a notification that was pressed, or a site's code. It waits until the wallet is open,
 * and it's forgotten when that takes too long.
 */
import { type Saved, walletId } from '@stillmine/core/wallet'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useLocation } from 'wouter'
import { useAroundWallet, useHome, useWallet } from '../bindings.tsx'
import { useOpen } from '../frame.tsx'
import { approves } from '../link.ts'
import { asking } from '../sites/visit.tsx'
import { LOOKS } from '../stranger.tsx'

interface Next {
  /** The page. Missing: whichever site is asking for something. */
  to?: string
  /** What that page is opened with. */
  state?: object
  /** Whose it is, on a phone with more than one address. */
  of?: Pick<Saved, 'network' | 'owner'>
  /** The payment it's about. Its receipt opens once the history has it. */
  hash?: string
}
/** A site's code is good for this long, and so is somebody's memory of what they pressed. */
const GOOD = 5 * 60_000
let next: (Next & { until: number }) | undefined
const watching = new Set<() => void>()
const set = (n: typeof next) => {
  next = n
  for (const f of watching) f()
}
export const goNext = (n: Next) => set({ ...n, until: Date.now() + GOOD })

const watch = (f: () => void) => {
  watching.add(f)
  return () => watching.delete(f)
}

/** Goes there. Beside every page of the wallet. */
export function Goes() {
  const { wallet } = useAroundWallet()
  const { phase, wallet: shown, wallets, sites } = useWallet()
  const n = useSyncExternalStore(watch, () => next)
  const [at] = useLocation()
  const open = useOpen()
  const [hash, setHash] = useState<string>()
  // What they pressed just now opens at once, wherever they are. If this page was asking for the passkey, that's called
  // off, as when they go back. What a site asks for comes later by itself, and never takes the place of an approval.
  // On a network where they have no wallet they're only visiting, and one of theirs elsewhere opens from there too.
  const here =
    phase === 'open'
      ? !!shown
      : phase === 'visiting' || (phase === 'none' && !n?.of && !!n?.to && LOOKS.test(n.to))
  const ready = here && (!!n?.to || !approves(at))
  const mine = !n?.of || (!!shown && walletId(n.of) === walletId(shown))
  const to = n && (n.to ?? (sites && siteAsking(sites.all)))
  // biome-ignore lint/correctness/useExhaustiveDependencies: `open` is new at every look, and only used once
  useEffect(() => {
    if (!n || !ready) return
    const { of } = n
    if (Date.now() > n.until || (of && !wallets.some((w) => walletId(w) === walletId(of))))
      return set(undefined)
    // Once it's on screen, this is asked again.
    if (of && !mine) return void wallet.pick(of)
    if (!to) return
    set(undefined)
    if (to !== at) open(to, n.state)
    setHash(n.hash)
  }, [n, ready, mine, to, wallets, wallet])
  return hash && shown && at === '/activity' ? (
    <Receipt hash={hash} of={walletId(shown)} onOpen={() => setHash(undefined)} />
  ) : null
}
const siteAsking = (all: Parameters<typeof asking>[0]) => {
  const site = asking(all)
  return site && `/sites/${site.id}`
}

/** The list is there first. The payment they pressed opens on it. */
function Receipt({ hash, of, onOpen }: { hash: string; of: string; onOpen(): void }) {
  const { data } = useHome()
  const open = useOpen()
  const row = data?.history?.rows.find((r) => r.hash === hash)
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when it's there
  useEffect(() => {
    if (!row) return
    onOpen()
    // The payment comes along, as from the list: it gets another number once Stellar's whole history has it.
    open(`/activity/${encodeURIComponent(row.id)}`, { row, of })
  }, [row?.id])
  return null
}
