/** The wallet, for React. One hook per question a screen can ask. */

import type { Coming } from '@stillmine/core/across/coming'
import { accountOf } from '@stillmine/core/address'
import { NETWORKS, type NetworkId, TIME, USDC } from '@stillmine/core/config'
import { after } from '@stillmine/core/earn/check'
import type { Pool } from '@stillmine/core/earn/read'
import { type Action, isRunning, oneTimeOf, type Store } from '@stillmine/core/flow'
import type { Passkeys } from '@stillmine/core/keys/passkey'
import { fromUnits } from '@stillmine/core/money'
import { isPaid } from '@stillmine/core/people'
import {
  moneyIn,
  placesOf,
  priceIn,
  sawLast,
  showMoney,
  showPrice,
  showRough,
  starred,
  starsOf,
} from '@stillmine/core/prefs'
import { reachWith } from '@stillmine/core/reach'
import { withBalances } from '@stillmine/core/read'
import { type Arrival, arrivals, withReceived } from '@stillmine/core/read/arrivals'
import type { Home } from '@stillmine/core/read/home'
import type { ListedCoin } from '@stillmine/core/read/known'
import { realCoin, type Span } from '@stillmine/core/read/price'
import { homeQuery, marketQuery, poolQuery, waysQuery } from '@stillmine/core/read/query'
import type { Row } from '@stillmine/core/read/rows'
import { KNOWN_THERE } from '@stillmine/core/read/trading'
import { roundName } from '@stillmine/core/rounds/check'
import { type Mine, withBet } from '@stillmine/core/rounds/query'
import { locale, ltr } from '@stillmine/core/say'
import type { Receiver } from '@stillmine/core/send/check'
import { type Nearby, type OurServer, ourServer, type PhoneKind, type SiteWho } from '@stillmine/core/server'
import {
  createWallet,
  type Keep,
  type Outside,
  type Saved,
  type State,
  type Wallet,
  walletId,
} from '@stillmine/core/wallet'
import { called, short } from '@stillmine/core/words'
import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  type ComponentType,
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { useLocation } from 'wouter'
import { alsoKeeps, pickedLanguage, setLanguage } from '../language.tsx'
import { throughFrame } from '../reach.ts'
import { pickedTheme, setTheme } from '../theme.ts'
import { comingAtKey, comingKey, withComing } from './across/keys.ts'
import { browserActions, browserKeep } from './keep.ts'
import { emptied } from './link.ts'

/** What only our extension has: its places, and the ways between them. */
export interface Extension {
  /** `asks`: the small window that another site's request opens. */
  place: 'popup' | 'panel' | 'tab' | 'asks'
  /** The full tab, at one of the wallet's pages. `state`: what that page is opened for. */
  tab(to?: string, state?: string): void
  /** Beside the page they're on. */
  panel(): void
  /** Another site is waiting for this window's answer. */
  who?: SiteWho
  /** Says when another site brings this window to the front. */
  raised?(f: () => void): () => void
  /** Stands where the code is scanned: the way to its next bigger place. */
  Next?: ComponentType
  /** Drawn where a wallet can't be made or opened, because one click elsewhere closes it. */
  Instead?: ComponentType
}
/** Saying something while it's closed: our app on a phone can, and a browser that takes messages. */
export interface PhoneTells {
  kind: PhoneKind
  /** What its owner lets us do, as the phone or the browser says. */
  allowed(): Promise<'yes' | 'no' | 'unasked'>
  /** Its own question. A phone asks it once, ever. */
  ask(): Promise<boolean>
  /**
   * Where a message to this device goes. Nothing while its owner doesn't let us, and then nothing is asked. `known`: the
   * one our server may still have, to have it forgotten.
   */
  token(known?: boolean): Promise<string | undefined>
  /** Tells our server what they want to hear, or to forget this device when that's nothing. `false`: it couldn't. */
  tell(): Promise<boolean>
  /** Its own settings for this app. A browser has no page we could open. */
  settings?: () => void
}
/**
 * What the other phone did. `far`: metres. `ink`: which of our colours its wallet has. `beside`: it touches this one,
 * and neither has said yet who pays. `wanted`: they want to pay. `gone`: they closed it again.
 */
export type Touched =
  | { is: 'near'; far: number; ink: number }
  | { is: 'alone' | 'beside' | 'wanted' | 'gone' | 'given' | 'wrong' | 'refused' }
  | { is: 'got'; text: string }
export interface Touching {
  /** `done`: they've finished or closed it. The same two phones then have to be apart before it counts again. */
  end(done: boolean): void
  /** To the phone that's beside this one: the link it can pay, or that this one wants to pay. */
  give(link: string): void
  wants(): void
}
/** Two phones held together. Only our app on a phone has it, and only a phone that's made for it. */
export interface Touch {
  /**
   * `tops`: iPhones, which know how far apart they are. `backs`: Android phones, where one is read as a tag. `tags`: an
   * iPhone that can read one of those too. `nfc`: it has the chip, whatever it's used for. Nothing: this phone can't, and the button isn't there.
   */
  can(): { by: 'tops' | 'backs'; gives: boolean; tags: boolean; nfc: boolean; on: boolean } | undefined
  /** `gives`: the link, on the phone that's paid. `asked`: they pressed the button for it. */
  start(
    is: { gives: string | undefined; ink: number; asked: boolean },
    tell: (what: Touched) => void,
  ): Touching
  /** Apple's own sheet, for a phone that shows itself as a tag. `says` stands on it. */
  read(says: string): void
  /** Where it's switched on. `app`: where they said no to it. */
  settings(app: boolean): void
}
export interface Around {
  wallet: Wallet
  server: OurServer
  /** A website: other wallets in the browser can be reached, and nobody's words are ever typed. Not so in an app. */
  site: boolean
  extension?: Extension | undefined
  tells?: PhoneTells | undefined
  touch?: Touch | undefined
}
const Context = createContext<Around | undefined>(undefined)

/** Made once, before the first render. */
export function browserWallet({
  base,
  passkeys,
  outside,
  nearby,
  extension,
  app,
  tells,
  touch,
  keep = browserKeep,
  store = browserActions,
}: {
  base: string
  passkeys: Passkeys
  /** Where it remembers things, if that's not this browser. */
  keep?: Keep
  store?: Store
  outside?: Outside
  nearby?: Nearby
  extension?: Extension
  /** The phone's own app. */
  app?: boolean
  tells?: (a: Pick<Around, 'wallet' | 'server'>) => PhoneTells
  touch?: Touch
}): Around {
  reachWith(throughFrame)
  const server = ourServer(base)
  const wallet = createWallet({
    ...{ keep, store, passkeys, server, base },
    ...(outside && { outside }),
    ...(nearby && { nearby }),
  })
  // Our front page has the same two choices and no wallet to keep them in, so a pick from there is taken over once.
  let picked = pickedLanguage()
  let worn = pickedTheme()
  alsoKeeps((language) => {
    if (wallet.get().phase === 'starting') picked = language
    else void wallet.prefer({ language })
  })
  wallet.watch(() => {
    const { phase, prefs } = wallet.get()
    if (phase === 'starting') return
    const other = worn
    worn = undefined
    if (other && other !== prefs.theme) return void wallet.prefer({ theme: other })
    setTheme(prefs.theme)
    const newer = picked
    picked = undefined
    if (newer && newer !== prefs.language) return void wallet.prefer({ language: newer })
    // Another window may have changed it. If it can't be reached, this one keeps the language it has.
    setLanguage(prefs.language).catch(() => undefined)
  })
  void wallet.start()
  return { server, wallet, extension, site: !extension && !app, tells: tells?.({ wallet, server }), touch }
}

export const WalletProvider = ({ value, children }: { value: Around; children: ReactNode }) => (
  <Context value={value}>{children}</Context>
)

export function useAroundWallet(): Around {
  const v = use(Context)
  if (!v) throw new Error('Outside the wallet')
  return v
}

/** A camera is only asked for in a full page. In a popup, and beside a page, there's Paste. */
export function useCamera(): boolean {
  const { extension } = useAroundWallet()
  return 'mediaDevices' in navigator && (!extension || extension.place === 'tab')
}

/** To where backup words are typed. On a website, to why they aren't typed there. */
export function useToWords(): () => void {
  const { site, extension } = useAroundWallet()
  const [, go] = useLocation()
  if (extension && extension.place !== 'tab') return () => extension.tab('/bring', 'backup')
  return () => (site ? go('/words') : go('/bring', { state: 'backup' }))
}

export function useWallet(): State {
  const { wallet } = useAroundWallet()
  return useSyncExternalStore(wallet.watch, wallet.get)
}

const none = () => () => undefined
/** The network a page is about, wallet or no wallet. */
export function useNetwork(): NetworkId {
  const v = use(Context)
  return useSyncExternalStore(v?.wallet.watch ?? none, () => v?.wallet.get().network ?? 'testnet')
}

/**
 * The wallet on screen, or the address they're looking at. For somebody without a wallet it's nobody's: what they see then
 * is what everybody can.
 */
export function useSaved(): Saved & { id: string; place: (typeof NETWORKS)[NetworkId] } {
  const { phase, network, wallet: open, visits, looking } = useWallet()
  // An address they only look at has no guard yet. It's read the same way.
  const nobody = phase === 'none' ? { network, owner: '', name: '' } : undefined
  const seen = visits ?? (looking ? { ...looking, name: looking.by.name } : nobody)
  const wallet = open ?? (seen && ({ ...seen, guard: '' } as unknown as Saved))
  if (!wallet) throw new Error('No wallet')
  return { ...wallet, id: walletId(wallet), place: NETWORKS[wallet.network] }
}

/** They have no wallet on this network, and look around. Whatever needs one leads to making it. */
export const useVisits = () => ['visiting', 'none'].includes(useWallet().phase)
/** They have none anywhere: somebody sent them here. */
export const useStranger = () => useWallet().phase === 'none'

/** Stands where an amount would, while they've closed the eye. */
export const DOTS = '•••'
/** What they have, unless they've hidden it. What a payment does is never hidden. */
export function useHide(): (amount: string) => string {
  const { hidden } = useWallet().prefs
  return useCallback((amount) => (hidden ? DOTS : amount), [hidden])
}

const HOUR = 3_600_000
/** The one list of everything there is to look at, with its price. It says nothing about whoever asks. */
export function useMarket() {
  const { server } = useAroundWallet()
  return useQuery(marketQuery(server))
}
/** What each place to earn brings, and what it has brought. The same for everybody. */
export function useWays() {
  const { server } = useAroundWallet()
  return useQuery(waysQuery(server))
}
/** One of them over time. The same for everybody, and it comes from our server, so nobody waits for a year of trades. */
export function useMarketLine(thing: string, span: Span) {
  const { server } = useAroundWallet()
  return useQuery({
    queryKey: ['market-line', thing, span],
    queryFn: ({ signal }) => server.marketLine(thing, span, signal),
    ...{ staleTime: TIME.market, refetchInterval: TIME.market },
  })
}
/** What they keep an eye on, and what a press on a star does. Written on this device, and nowhere else. */
export function useStars(): [stars: readonly string[], press: (thing: string) => void] {
  const { wallet } = useAroundWallet()
  const { prefs } = useWallet()
  return [starsOf(prefs), (thing) => void wallet.prefer({ stars: starred(prefs, thing) })]
}
/** What they opened last. Written on this device, and nowhere else. */
export function useSeen() {
  const { wallet } = useAroundWallet()
  const { prefs } = useWallet()
  return {
    seen: prefs.seen ?? [],
    saw: (thing: string) => void wallet.prefer({ seen: sawLast(prefs, thing) }),
    forget: () => void wallet.prefer({ seen: [] }),
  }
}
/** What a dollar buys in every money there is a choice of. */
export function useRates(when = true) {
  const { server } = useAroundWallet()
  return useQuery({
    ...{ queryKey: ['rates'], queryFn: () => server.rates(), enabled: when },
    ...{ staleTime: HOUR, refetchInterval: HOUR },
  }).data
}
/** Dollars, in the money they chose. */
export function useMoney() {
  const { currency } = useWallet().prefs
  const rates = useRates(currency !== 'USD')
  return useMemo(() => {
    const { format, used } = moneyIn(0, currency, rates)
    return {
      currency,
      rates,
      money: (usd: number) => plainly(showMoney(usd, currency, rates, locale())),
      price: (usd: number) => plainly(showPrice(usd, currency, rates, locale())),
      rough: (usd: number) => plainly(showRough(usd, currency, rates, locale())),
      parts: (usd: number) => moneyIn(usd, currency, rates),
      /** What a dollar is in it, and how a price that's counted in it already is written. */
      rate: used === 'USD' ? 1 : (rates?.of[used] ?? 1),
      written: (n: number, digits?: number) => plainly(priceIn(n, format, locale(), digits)),
      /** The same without a sign, where there's little room. */
      bare: (n: number, digits = placesOf(n)) =>
        plainly(
          new Intl.NumberFormat(locale(), {
            ...{ minimumFractionDigits: digits, maximumFractionDigits: digits },
          }).format(n),
        ),
    }
  }, [currency, rates])
}

/** Arabic amounts arrive with their own marks for direction, and those turn “US$” round in the middle of a line. */
const plainly = (money: string) => ltr(money.replace(/[\u200e\u200f\u061c]/g, ''))

/** The coins that big wallets list, by their mainnet name. Kept for a day: it's how a real logo is told from a copy. */
export function useListed(when = true): ReadonlyMap<string, ListedCoin> {
  const { data } = useLists(when)
  return useMemo(() => new Map(data?.map((c) => [c.id, c])), [data])
}
export function useLists(when = true) {
  const { server } = useAroundWallet()
  return useQuery({
    ...{ queryKey: ['listed'], queryFn: () => server.coins(), enabled: when },
    ...{ staleTime: 24 * HOUR, refetchInterval: false },
  })
}
/** A name under a coin: who the public lists say made it, or the start and end of their address. */
export function useMaker() {
  const { network } = useSaved()
  const listed = useListed()
  return (a: { id: string; issuer: string }) =>
    a.id === USDC[network] ? 'Circle' : (KNOWN_THERE[a.id]?.by ?? listed.get(a.id)?.by ?? short(a.issuer))
}
/** Whether our guard and server work on a network. Undefined while nobody has said. */
export function useOpenOn(network: NetworkId): boolean | undefined {
  const { data } = useServed()
  // A network it doesn't serve isn't in its answer at all.
  return data && data[network] === true
}
/** A server that has just started says no for a few seconds, and nobody should be stuck with that. In milliseconds. */
const STARTS = 3_000
function useServed() {
  const { server } = useAroundWallet()
  return useQuery({
    ...{ queryKey: ['ready'], queryFn: () => server.ready() },
    refetchInterval: ({ state: { data } }) =>
      !data ? TIME.refresh : Object.values(data).every(Boolean) ? false : STARTS,
  })
}

type Picture = (coin: string) => string | undefined
export const Pictures = createContext<Picture>(() => undefined)
export const usePicture = (coin: string) => use(Pictures)(coin)
export function WithPictures({ children }: { children: ReactNode }) {
  const { server } = useAroundWallet()
  const network = useNetwork()
  const listed = useListed()
  const picture = useCallback(
    (coin: string) => {
      // Our server has these itself, so no list has to be read first.
      if (KNOWN_THERE[coin]) return server.logo(network, coin)
      const real = realCoin(network, coin)
      return real && listed.get(real)?.logo ? server.logo(network, coin) : undefined
    },
    [listed, network, server],
  )
  return <Pictures value={picture}>{children}</Pictures>
}

export type Called = (address: string) => string
/** The name for an address, when there is one: what they called it, their own wallet, or a known exchange. */
export function useNames(): (address: string) => string | undefined {
  const { people, wallets, wallet } = useWallet()
  const { data } = useHome()
  const names = data?.history?.names
  return useMemo(() => {
    const here = <T extends { network: NetworkId }>(x: T) => x.network === wallet?.network
    const known = new Map<string, string>([
      ...Object.entries(names ?? {}).map(([a, k]) => [a, k.name] as const),
      ...wallets.filter(here).map((w) => [w.owner, w.name] as const),
      ...people.filter(here).map((p) => [p.address, p.name] as const),
    ])
    return (address) => known.get(address)
  }, [people, wallets, wallet?.network, names])
}
/** That name, or its first and last letters. */
export function useCalled(): Called {
  const names = useNames()
  return useMemo(() => (address) => names(address) ?? called(address), [names])
}

/** The same, with what the public lists said when this address was looked up to be paid. */
export function useNameOf(address: string): string {
  const { network } = useSaved()
  const called = useCalled()
  const { data } = useQuery<Receiver>({ queryKey: [network, address, 'receiver'], queryFn: skipToken })
  const known = data?.known === 'unknown' ? undefined : data?.known?.name
  const name = called(address)
  return name === short(address) ? (known ?? name) : name
}

/** What was typed, once they've stopped typing for that long. */
export function usePaused<T>(typed: T, ms: number): T {
  const [still, setStill] = useState(typed)
  useEffect(() => {
    const id = setTimeout(() => setStill(typed), ms)
    return () => clearTimeout(id)
  }, [typed, ms])
  return still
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
  const { network, owner, guard } = useSaved()
  return useQuery({
    ...homeQuery(server, network, owner, guard),
    // The live line says when something changed. This is only for the day it's silently wrong.
    refetchInterval: live ? TIME.refresh * 2 : TIME.refresh,
  })
}

/** The pool, and what a wallet has there. `near`: they're looking at the pool itself, so its rate is kept fresh. */
export function usePool(near?: boolean, of?: Pick<Saved, 'network' | 'owner'> & { guard?: string }) {
  const { actions } = useWallet()
  const visits = useVisits()
  const here = useSaved()
  const { network, owner, guard } = of ?? here
  const q = poolQuery(network, owner, guard ?? '', near)
  // In the middle of it, an answer could have it twice or not at all. Its end brings a new one.
  const moving = actions.some((a) => a.what.kind === 'earn' && a.owner === owner && isRunning(a))
  return useQuery({ ...q, enabled: !!guard || visits, ...(moving && { refetchInterval: false as const }) })
}
/** What lending a coin brings in a year, as the pool on their network pays it now. Nothing, when it doesn't take it. */
export function useLends(): (coin: string) => number | undefined {
  const { data } = usePool()
  return (coin) => data?.coins.find((c) => c.id === coin && c.open)?.lends
}
/** What the pool itself thinks its coins cost. Read only where a loan is looked at: it takes Stellar's whole library. */
export function usePoolPrices(when: boolean) {
  const { wallet } = useAroundWallet()
  const { network } = useSaved()
  const oracle = usePool().data?.oracle
  return useQuery({
    queryKey: [network, 'pool-prices', oracle],
    queryFn: () => wallet.poolPrices(oracle ?? ''),
    enabled: when && !!oracle,
    ...{ staleTime: TIME.refresh, refetchInterval: TIME.refresh, retry: 1, retryDelay: 300 },
    meta: { passing: true },
  })
}

/** When this page was loaded. An answer from before that was kept from the last time. */
export const LOADED = Date.now()

/** How it stands with this wallet's keys and permissions. Anyone could look this up, so it needs no passkey. */
export function useHealth(when: boolean | 'always' = true) {
  const { wallet } = useAroundWallet()
  const { network, owner, key } = useSaved()
  const { change } = useWallet()
  const visits = useVisits()
  return useQuery({
    // An answer about the passkey this device had before would say that this device was removed.
    queryKey: [network, owner, 'health', key],
    queryFn: () => wallet.health(),
    // In the middle of a change it's open on purpose. Read then, that would still be said once the change is over.
    enabled: !!when && !visits && (!change || change.step === 'done'),
    // Someone may have been cut off since. The last answer is only there to draw the page at once.
    staleTime: 5_000,
    refetchOnMount: when === 'always' ? 'always' : true,
  })
}

/**
 * Money from these is no news: it was theirs all along, or they've just taken it from a link themselves. What a swap
 * brings comes from the wallet's own guard.
 */
export const ownOf = (actions: readonly Action[], guard: string): ReadonlySet<string> =>
  new Set([guard, ...oneTimeOf(actions), ...emptied])

/** How long money that just arrived is news on Home. */
export const NEWS = 7_000

/**
 * Keeps Home true without asking all the time: a finished payment brings its own new balances, and money arriving
 * shows at once, then is checked against a fresh answer. Mounted once, above every screen.
 */
export function useKeepFresh() {
  const { wallet } = useAroundWallet()
  const { actions, wallet: saved, change, sites } = useWallet()
  const cache = useQueryClient()
  const done = useRef(new Map<string, 'over' | 'read'>())
  const owner = saved?.owner
  const network = saved?.network

  useEffect(() => {
    for (const a of actions) {
      // Another try of one keeps its name, and brings an end of its own.
      if (isRunning(a)) done.current.delete(a.id)
      // Stellar's word that it happened and the new balances come apart, and either can be first.
      const now = a.end?.balances ? 'read' : 'over'
      const was = done.current.get(a.id)
      if (isRunning(a) || was === now || was === 'read') continue
      done.current.set(a.id, now)
      if (a.state === 'done') settle(cache, a)
    }
  }, [actions, cache])

  const changed = change?.step === 'done' ? change.at : undefined
  useEffect(() => {
    if (!changed) return
    for (const what of ['health', 'home']) void cache.invalidateQueries({ queryKey: [network, owner, what] })
    // What a collection lets this wallet do may be the very thing that changed. The old answer would offer it again.
    cache.removeQueries({ queryKey: [network, owner, 'gives'] })
  }, [changed, network, owner, cache])

  /** Opened for another site, or closed again. What was read before that isn't true anymore. */
  const opened = !!sites?.visit
  const was = useRef(opened)
  useEffect(() => {
    if (was.current === opened) return
    was.current = opened
    void cache.invalidateQueries({ queryKey: [network, owner, 'health'] })
  }, [opened, network, owner, cache])
  // Another site can have moved anything: money, collectibles, or what they have in the pool.
  const landed = sites?.yes?.end === 'landed' ? sites.yes.hash : undefined
  useEffect(() => {
    if (!landed) return
    for (const what of ['home', 'pool', 'items', 'rounds', 'trades'])
      void cache.invalidateQueries({ queryKey: [network, owner, what] })
  }, [landed, network, owner, cache])

  useEffect(
    () =>
      wallet.onReceived((m, landed) => {
        if (m.owner !== owner || m.network !== network) return
        const key = [m.network, m.owner, 'home']
        // What a swap brought came with what it took. This would show the one without the other.
        const theirs = wallet
          .get()
          .actions.some((a) => a.owner === owner && (a.sent === m.hash || a.end?.hash === m.hash))
        if (landed !== undefined && !theirs)
          cache.setQueryData<Home>(key, (h) => h && withReceived(h, m, Date.now(), landed))
        void cache.invalidateQueries({ queryKey: key })
      }),
    [wallet, owner, network, cache],
  )

  useEffect(
    () =>
      wallet.onComing((on, to, c) => {
        cache.setQueryData<Coming>(comingAtKey(on, c.id), c)
        cache.setQueryData<Coming[]>(comingKey(on, to), (list) => withComing(list, c))
        if (c.state === 'here') void cache.invalidateQueries({ queryKey: [on, to, 'home'] })
      }),
    [wallet, cache],
  )
}

/** True once this has been on screen, or `on`, that long. For words that would only flicker if they came at once. */
export function useWaited(ms: number, on = true): boolean {
  const [waited, setWaited] = useState(false)
  useEffect(() => {
    if (!on) return
    const id = setTimeout(() => setWaited(true), ms)
    return () => {
      clearTimeout(id)
      setWaited(false)
    }
  }, [ms, on])
  return waited
}

/** Milliseconds that a number from before may stand. Longer than any of the lists takes to be read again. */
export const STANDS = 10_000

/**
 * Lending, betting and trading only move money from one list to another, and the lists are read one after the other.
 * Until both know of it, the number from before stands. Without this it dips by that money for a moment.
 */
export function useSteady<T>(now: T, between: boolean): T {
  const tooLong = useWaited(STANDS, between)
  const before = useRef(now)
  const stands = between && !tooLong && before.current !== undefined
  if (!stands) before.current = now
  return stands ? before.current : now
}

/** Paid while the page was still opening counts. */
const JUST = 60_000
/**
 * Money that arrives while this screen is open. It stays until they leave: they may be looking at another tab.
 * `is`: which money they're waiting for.
 */
export function useNews(is: (a: Arrival) => boolean = () => true): Arrival | undefined {
  const { data } = useHome()
  const { actions } = useWallet()
  const { guard } = useSaved()
  const before = useRef(data)
  const [opened] = useState(Date.now)
  const [news, setNews] = useState<Arrival>()
  // Known before the new answer is on screen, or its line would show for a moment and then open again as news.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new answer can bring money
  useLayoutEffect(() => {
    if (!data) return
    const came = arrivals(before.current, data, opened - JUST, ownOf(actions, guard)).find(is)
    before.current = data
    if (came) setNews(came)
  }, [data])
  return news
}

/** Said for as long as Home says it. Then how the wallet stands matters more again. */
export function useSaid(news?: Arrival): Arrival | undefined {
  const [over, setOver] = useState<Arrival>()
  useEffect(() => {
    if (!news) return
    const id = setTimeout(() => setOver(news), NEWS)
    return () => clearTimeout(id)
  }, [news])
  return news === over ? undefined : news
}

/** Everyone they've paid, saved, or are themselves, as far as the history has been read. Nobody else is known. */
export function useKnown(rows?: readonly Row[]): ReadonlySet<string> {
  const { people, wallets } = useWallet()
  return useMemo(
    () =>
      new Set([
        ...(rows ?? []).flatMap((r) => (isPaid(r) ? [r.who] : [])),
        ...[...people.map((p) => p.address), ...wallets.map((w) => w.owner)].map(accountOf),
      ]),
    [rows, people, wallets],
  )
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
  const { what } = a
  if (what.kind === 'earn') {
    const there = [a.network, a.owner, 'pool']
    // After more than one try, only the pool itself knows which of them it was.
    if (block && !a.tried)
      cache.setQueryData<Pool>(there, (p) => p && { ...p, ...after(p, what, block, a.end?.got) })
    void cache.invalidateQueries({ queryKey: there })
  }
  if (what.kind === 'bet') {
    const mine = [a.network, a.owner, 'rounds']
    if (block && !a.tried) cache.setQueryData<Mine>(mine, (m) => m && withBet(m, what, block))
    void cache.invalidateQueries({ queryKey: mine })
    void cache.invalidateQueries({ queryKey: [a.network, 'round', roundName(what.round)] })
  }
  if (what.kind === 'trade')
    for (const its of ['trades', 'ended'])
      void cache.invalidateQueries({ queryKey: [a.network, a.owner, its] })
  if (what.kind === 'give') void cache.invalidateQueries({ queryKey: [a.network, a.owner, 'items'] })
}
