/** The wallet, for React. One hook per question a screen can ask. */
import { NETWORKS, type NetworkId, TIME } from '@stillmine/core/config'
import { type Action, isRunning } from '@stillmine/core/flow'
import type { Passkeys } from '@stillmine/core/keys/passkey'
import { fromUnits } from '@stillmine/core/money'
import { withBalances } from '@stillmine/core/read'
import { type Arrival, arrivals, withReceived } from '@stillmine/core/read/arrivals'
import type { Home } from '@stillmine/core/read/home'
import { homeQuery } from '@stillmine/core/read/query'
import { type OurServer, ourServer } from '@stillmine/core/server'
import { createWallet, type Saved, type State, type Wallet } from '@stillmine/core/wallet'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, type ReactNode, use, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { browserActions, browserKeep } from './keep.ts'

export interface Around {
  wallet: Wallet
  server: OurServer
}
const Context = createContext<Around | undefined>(undefined)

/** Made once, before the first render. */
export function browserWallet(base: string, passkeys: Passkeys): Around {
  const server = ourServer(base)
  const wallet = createWallet({ keep: browserKeep, store: browserActions, passkeys, server, base })
  void wallet.start()
  return { server, wallet }
}

export const WalletProvider = ({ value, children }: { value: Around; children: ReactNode }) => (
  <Context value={value}>{children}</Context>
)

export function useAroundWallet(): Around {
  const v = use(Context)
  if (!v) throw new Error('Outside the wallet')
  return v
}

export function useWallet(): State {
  const { wallet } = useAroundWallet()
  return useSyncExternalStore(wallet.watch, wallet.get)
}

/** The wallet on screen. Only for screens that show when there is one. */
export function useSaved(): Saved & { place: (typeof NETWORKS)[NetworkId] } {
  const { wallet } = useWallet()
  if (!wallet) throw new Error('No wallet')
  return { ...wallet, place: NETWORKS[wallet.network] }
}

/** A clock for words that change while someone watches. */
export function useNow(every = 1_000): number {
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), every)
    return () => clearInterval(id)
  }, [every])
  return now
}

export function useHome() {
  const { server } = useAroundWallet()
  const { live } = useWallet()
  const { network, owner } = useSaved()
  const cache = useQueryClient()
  const key = [network, owner, 'home']
  return useQuery({
    ...homeQuery(server, network, owner, () => cache.getQueryData<Home>(key)?.block ?? 0),
    // The live line says when something changed. This is only for the day it's silently wrong.
    refetchInterval: live ? TIME.refresh * 2 : TIME.refresh,
  })
}

/** How it stands with this wallet's keys and permissions. Anyone could look this up, so it needs no passkey. */
export function useHealth(when: boolean | 'always' = true) {
  const { wallet } = useAroundWallet()
  const { network, owner } = useSaved()
  return useQuery({
    queryKey: [network, owner, 'health'],
    queryFn: () => wallet.health(),
    enabled: !!when,
    // Someone may have been cut off since. The last answer is only there to draw the page at once.
    staleTime: 5_000,
    refetchOnMount: when === 'always' ? 'always' : true,
  })
}

/** How long money that just arrived is news on Home. */
export const NEWS = 7_000

/**
 * Keeps Home true without asking all the time: a finished payment brings its own new balances, and money arriving
 * shows at once, then is checked against a fresh answer. Mounted once, above every screen.
 */
export function useKeepFresh() {
  const { wallet } = useAroundWallet()
  const { actions, wallet: saved, change } = useWallet()
  const cache = useQueryClient()
  const done = useRef(new Set<string>())
  const owner = saved?.owner
  const network = saved?.network

  useEffect(() => {
    for (const a of actions) {
      if (isRunning(a) || done.current.has(a.id)) continue
      done.current.add(a.id)
      if (a.state === 'done') settle(cache, a)
    }
  }, [actions, cache])

  const changed = change?.step === 'done' ? change.at : undefined
  useEffect(() => {
    if (!changed) return
    for (const what of ['health', 'home']) void cache.invalidateQueries({ queryKey: [network, owner, what] })
  }, [changed, network, owner, cache])

  useEffect(
    () =>
      wallet.onReceived((m) => {
        if (m.owner !== owner || m.network !== network) return
        const key = [m.network, m.owner, 'home']
        cache.setQueryData<Home>(key, (h) => h && withReceived(h, m, Date.now()))
        void cache.invalidateQueries({ queryKey: key })
      }),
    [wallet, owner, network, cache],
  )
}

/** True once this has been on screen that long. For words that would only flicker if they came at once. */
export function useWaited(ms: number): boolean {
  const [waited, setWaited] = useState(false)
  useEffect(() => {
    const id = setTimeout(() => setWaited(true), ms)
    return () => clearTimeout(id)
  }, [ms])
  return waited
}

/** Money that arrives while this screen is open. It stays until they leave: they may be looking at another tab. */
export function useNews(): Arrival | undefined {
  const { data } = useHome()
  const before = useRef(data)
  const [news, setNews] = useState<Arrival>()
  useEffect(() => {
    if (!data) return
    const [came] = arrivals(before.current, data)
    before.current = data
    if (came) setNews(came)
  }, [data])
  return news
}

/** The new balance shows in the same moment as "Sent". The history follows with the next answer. */
function settle(cache: ReturnType<typeof useQueryClient>, a: Action) {
  const key = [a.network, a.owner, 'home']
  const { balances, block } = a.end ?? {}
  if (balances && block)
    cache.setQueryData<Home>(
      key,
      (h) =>
        h &&
        withBalances(
          h,
          balances.map((b) => ({ id: b.id, amount: fromUnits(BigInt(b.units)) })),
          block,
        ),
    )
  void cache.invalidateQueries({ queryKey: key })
}
