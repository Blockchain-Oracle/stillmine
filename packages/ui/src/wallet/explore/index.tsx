/**
 * Explore: "what's out there today?" Every kind of it is a page of its own, under one row of words. On a computer the one
 * they pressed stands beside the list.
 */
import { t } from '@lingui/core/macro'
import { ROUNDS } from '@stillmine/core/config'
import { inOrder, isCoinKind, type Thing } from '@stillmine/core/market'
import { locale } from '@stillmine/core/say'
import { hasTrades } from '@stillmine/core/trade/query'
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Redirect, useLocation } from 'wouter'
import { useOnline } from '../../data.tsx'
import { Search } from '../../icons/bold.tsx'
import { useMarket, useSaved, useSeen } from '../bindings.tsx'
import { keep, keeps, Title, Top, useKept, useOpen, useWide } from '../frame.tsx'
import { Glance } from '../market/glance.tsx'
import { onlyPerp, perpAt, perpOf, perpsOf } from '../perps/at.ts'
import { RoundList } from '../rounds/offers.tsx'
import { Bringing } from '../sites/bringing.tsx'
import { ahead } from '../sites/drawer.tsx'
import { NoPrices, ThingsWait, useThingPage } from '../thing.tsx'
import { isLost } from '../undone.tsx'
import { From } from '../watch.tsx'
import { CoinsList, EarnList, PerpsList, RealList } from './lists.tsx'
import { Now } from './now.tsx'
import { type As, keyOf, paying } from './row.tsx'
import { SitesList } from './sites.tsx'
import { hungOn, ranked } from './slope.ts'
import { Kinds } from './words.tsx'
import '../swap/swap.css'
import './explore.css'

const KINDS = ['now', 'coins', 'real', 'rounds', 'perps', 'earn', 'sites'] as const
type Kind = (typeof KINDS)[number]
const pathOf = (k: Kind) => (k === 'now' ? '/explore' : `/explore/${k}`)
const saysKind = (k: Kind) =>
  ({
    now: () => t`Now`,
    coins: () => t`Coins`,
    real: () => t`Real assets`,
    rounds: () => t`Up or Down`,
    perps: () => t`Perps`,
    earn: () => t`Earn`,
    sites: () => t`Sites`,
  })[k]()

/** `kind`: from the address. `top`: the wallet's own first line. */
export function Explore({ kind = 'now', top }: { kind?: string | undefined; top: ReactNode }) {
  const has = useHas()
  const now = KINDS.find((k) => k === kind && has(k))
  return now ? <Page kind={now} top={top} /> : <Redirect to="/explore" replace />
}

/** Rounds and perps are only where their contracts are. */
function useHas() {
  const { network } = useSaved()
  return (k: Kind) => (k === 'rounds' ? !!ROUNDS[network] : k !== 'perps' || hasTrades(network))
}

function Page({ kind, top }: { kind: Kind; top: ReactNode }) {
  const page = useRef<HTMLElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const [, go] = useLocation()
  const open = useOpen()
  const wide = useWide()
  const has = useHas()
  // Which way the page comes in: from the side its word is on.
  const was = useRef(kind)
  const [way, setWay] = useState<'on' | 'back'>()
  if (was.current !== kind) {
    setWay(KINDS.indexOf(kind) > KINDS.indexOf(was.current) ? 'on' : 'back')
    was.current = kind
  }

  /** Coming back finds it read to the same line. Another kind starts at its top, and the row of words stays put. */
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for each kind
  useLayoutEffect(() => {
    const el = page.current
    const { read } = keeps()
    if (!el) return
    const stuck = (strip.current?.offsetTop ?? 0) - headOf(el)
    el.scrollTo(0, typeof read === 'number' ? read : Math.min(el.scrollTop, Math.max(0, stuck)))
  }, [kind])
  // The way to search is in the first line once the field has gone.
  useEffect(() => {
    const el = page.current
    if (!el) return
    const read = () => {
      const stuck = (strip.current?.offsetTop ?? 0) - headOf(el)
      el.toggleAttribute('data-stuck', el.scrollTop > Math.max(4, stuck - 4))
    }
    read()
    el.addEventListener('scroll', read, { passive: true })
    return () => el.removeEventListener('scroll', read)
  }, [])

  const pick = (to: Kind) => {
    if (to === kind) return page.current?.scrollTo({ top: 0, behavior: 'smooth' })
    keep({ read: page.current?.scrollTop })
    go(pathOf(to))
  }
  return (
    <main ref={page} className="sc sw ex">
      <Top>{top}</Top>
      <Title className="sr-only">{t`Explore`}</Title>
      {!wide && (
        <button type="button" className="ex-ask" onClick={() => open('/find')}>
          <Search size={21} />
          <span>{t`Coins, people or “pay Ana 5”`}</span>
        </button>
      )}
      <div ref={strip} className="ex-strip">
        <Kinds
          name={t`Explore`}
          all={KINDS.filter(has).map((k) => [k, saysKind(k)] as const)}
          now={kind}
          onPick={pick}
        />
      </div>
      <View key={kind} {...{ kind, way, wide }} onKind={pick} />
    </main>
  )
}
const headOf = (el: HTMLElement) => el.querySelector<HTMLElement>('.wl-top')?.offsetHeight ?? 0

function View({
  kind,
  way,
  wide,
  onKind,
}: {
  kind: Kind
  way: 'on' | 'back' | undefined
  wide: boolean
  onKind: (k: Kind) => void
}) {
  const market = useMarket()
  const { data } = market
  const online = useOnline()
  const { place, network } = useSaved()
  const open = useOpen()
  const pageOf = useThingPage()
  const [opened, setOpened] = useKept<string | undefined>('opened', undefined)
  const things = data?.things
  const { saw } = useSeen()
  const onOpen = (it: Thing, as?: As) => {
    saw(it.id)
    const perp = as === 'perp' && perpOf(network, it)
    if (wide) setOpened(keyOf(it, as))
    else open(perp ? perpAt(perp) : pageOf(it))
  }
  // Beside the list something always stands open: what moved most, until they press another.
  const first = wide && kind !== 'sites' ? firstOf[kind](things ?? []) : undefined
  const beside = (first && things?.find((it) => opened === it.id || opened === keyOf(it, 'perp'))) ?? first
  const as: As =
    beside && keyOf(beside, 'perp') === (opened ?? (kind === 'perps' && keyOf(beside, 'perp')))
      ? 'perp'
      : 'coin'
  const perp = beside && (as === 'perp' ? perpOf(network, beside) : onlyPerp(network, beside))
  const list = { onOpen, opened: beside && keyOf(beside, as) }
  useEffect(() => {
    if (kind === 'sites') ahead()
  }, [kind])
  const onSite = (id: string) => open(`/sites/${id}`)
  return (
    <div className="ex-both">
      <div className="ex-view" data-way={way}>
        {kind === 'sites' ? (
          <SitesList />
        ) : kind === 'rounds' ? (
          <RoundList />
        ) : !things && isLost(market, online) ? (
          <NoPrices />
        ) : kind === 'now' ? (
          <Now market={data} onEarn={() => onKind('earn')} onRounds={() => onKind('rounds')} {...list} />
        ) : !things ? (
          <ThingsWait many={8} label={t`Loading prices`} />
        ) : kind === 'coins' ? (
          <CoinsList things={things} {...list} />
        ) : kind === 'real' ? (
          <RealList things={things} {...list} />
        ) : kind === 'perps' ? (
          <PerpsList things={things} {...list} />
        ) : (
          <EarnList things={things} {...list} />
        )}
        {kind !== 'sites' && things && (
          <footer>
            {!online && <p className="wl-from">{t`You’re offline. Prices from ${timeOf(data.at)}.`}</p>}
            {place.friendbot && <From />}
          </footer>
        )}
      </div>
      {beside && (
        <aside className="ex-pane" aria-label={t`The one you opened`}>
          <Glance
            key={keyOf(beside, as)}
            of={beside}
            perp={perp}
            onOpen={() => open(perp ? perpAt(perp) : pageOf(beside))}
            onAlert={() => open(pageOf(beside), { rings: true })}
            onWay={(long) => perp && open(perpAt(perp), { long })}
          />
        </aside>
      )}
      {wide && kind === 'sites' && (
        <aside className="ex-pane" aria-label={t`Connect a site`}>
          <h2>{t`Connect a site`}</h2>
          <Bringing onSite={onSite} first />
        </aside>
      )}
    </div>
  )
}
/** What stands beside each list before anything is pressed: the one that leads it. */
const firstOf: Record<Exclude<Kind, 'sites'>, (things: readonly Thing[]) => Thing | undefined> = {
  now: (things) => ranked(hungOn(things), '1D')[0]?.[0],
  coins: (things) => inOrder(things, 'volume').find((it) => isCoinKind(it.kind)),
  real: (things) => paying(things).find((it) => it.kind === 'bill'),
  rounds: (things) => things.find((it) => it.id === 'BTC'),
  perps: (things) => perpsOf(things)[0]?.it,
  earn: (things) => paying(things)[0],
}
const timeOf = (at: number) =>
  new Intl.DateTimeFormat(locale(), { hour: '2-digit', minute: '2-digit' }).format(at)
