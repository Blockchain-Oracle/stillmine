/**
 * The places to earn, as they are for this wallet: what each brings today, what of it is theirs, and what can be done
 * there on the network they're on. What our server wrote down says what a place brought. What's theirs, and what the pool
 * brings at this moment, comes from Stellar itself.
 */
import { LEND, USDC, VAULTS, type VaultId } from '@stillmine/core/config'
import { OTHERS, WAYS, type Way, type WayId, type WayNow, wayOn } from '@stillmine/core/earn/ways'
import { thingOf } from '@stillmine/core/market'
import { holdings } from '@stillmine/core/read/holdings'
import { useMemo } from 'react'
import { useAround } from '../../data.tsx'
import { useHome, useMarket, usePool, useSaved, useWallet, useWays } from '../bindings.tsx'
import { useHeld } from '../market/trade.tsx'
import { usdOf } from '../rounds/slips.ts'

const XLM = 'native'
/** What was read longer ago than this says nothing about today. */
const STALE = 86_400_000
/** Less than this in a year is nothing. */
export const NOTHING = 0.001

export interface Place {
  id: WayId
  way: Way
  /** What our server knows of it. */
  now: WayNow | undefined
  /** In a year, as it is today: everything, and what of that somebody pays on top, until that second. */
  rate: number | undefined
  extra: number
  until: number | undefined
  /** What goes in here, and what one of it costs. */
  coin: string
  usd: number | undefined
  /** Lent to a pool, put in a vault, bought like a coin, or only there on Mainnet. */
  how: 'pool' | 'vault' | 'coin' | 'look'
  /** Theirs, and what of it can come out at this moment. */
  units: bigint
  worth: number
  left: bigint
  /** Nothing comes out before this moment. */
  from: number | undefined
  open: boolean
  /** Parts of one that stay there, going in and coming out. */
  keeps: number
}
const isVault = (id: WayId): id is VaultId => id === 'gami' || id === 'gami-xlm' || id === 'pot'
/** The one of the pool's coins a way is about, on this network. */
const inPool = (id: WayId, lends: readonly string[], network: 'mainnet' | 'testnet') =>
  id === 'blend'
    ? lends.find((c) => c.startsWith('USDC:'))
    : id === 'blend-xlm'
      ? lends.find((c) => c === XLM)
      : id === 'blend-eur' && network === 'mainnet'
        ? lends.find((c) => c.startsWith('EURC:'))
        : undefined

export function usePlaces() {
  const { network } = useSaved()
  const { actions } = useWallet()
  const { online, now } = useAround()
  const { data: home } = useHome()
  const { data: market } = useMarket()
  const pool = usePool(true)
  const ways = useWays()
  const lumens = useHeld(thingOf(market?.things ?? [], XLM)?.usd ?? home?.prices[XLM]?.usd)
  const minute = Math.floor(now / 60_000)
  const list = home ? holdings(home, actions) : undefined

  const places = useMemo(() => {
    const things = market?.things ?? []
    const at = minute * 60_000
    const { lends } = LEND[network]
    const one = (id: WayId): Place => {
      const way = wayOn(id, network)
      const [pools, vaults] = [inPool(id, lends, network), isVault(id) ? VAULTS[network]?.[id] : undefined]
      const said = network === 'testnet' && (pools || vaults) ? ways.data?.testnet[id] : ways.data?.ways[id]
      const told = said && (!online || at - said.at < STALE) ? said : undefined
      const more = told?.more && (!told.until || told.until * 1_000 > at) ? told.more : 0
      const here = pools ? pool.data?.coins.find((c) => c.id === pools) : undefined
      const v = vaults ? pool.data?.vaults?.find((x) => x.id === id) : undefined
      const bought = network === 'mainnet' && way.holds
      const coin =
        pools ?? vaults?.coin ?? (way.coin === XLM ? XLM : id === 'blend-eur' ? way.coin : USDC[network])
      const held = bought ? list?.find((h) => h.id === way.holds) : undefined
      const usd = bought
        ? (home?.prices[way.holds as string]?.usd ?? thingOf(things, way.holds as string)?.usd)
        : coin === XLM
          ? lumens
          : coin.startsWith('USDC:')
            ? 1
            : (home?.prices[coin]?.usd ?? thingOf(things, coin)?.usd)
      const units = here ? (pool.data?.mine?.lent[coin] ?? 0n) : (v?.mine ?? held?.units ?? 0n)
      const left = here?.left ?? v?.free ?? units
      return {
        ...{ id, way, now: told, coin, usd, units },
        rate: here ? here.lends : told?.own === undefined ? undefined : told.own + more,
        ...{ extra: here ? 0 : more, until: more ? told?.until : undefined },
        how: pools ? 'pool' : vaults ? 'vault' : bought ? 'coin' : 'look',
        worth: usdOf(units) * (usd ?? 0),
        left: units < left ? units : left,
        from: v?.from ? v.from * 1_000 : undefined,
        open: here ? here.open && (pool.data?.status ?? 0) <= 3 : (v?.open ?? true),
        keeps: v?.keeps ?? 0,
      }
    }
    return Object.fromEntries((Object.keys(WAYS) as WayId[]).map((id) => [id, one(id)])) as Record<
      WayId,
      Place
    >
  }, [network, home, market, pool.data, ways.data, lumens, list, online, minute])

  return {
    places,
    /** What each brings is known, or won't be. */
    known: !!ways.data || ways.isError,
    /** What's theirs is known. */
    mine: !!pool.data?.mine,
    at: ways.dataUpdatedAt,
    silent: !pool.data && pool.isError,
    busy: pool.isFetching,
    again: () => [void pool.refetch(), void ways.refetch()],
  }
}
export type Places = Record<WayId, Place>
/** In dollars, everything that lies in one of them now, the largest first. */
export const inThere = (p: Places) =>
  Object.values(p)
    .filter((x) => x.units > 0n)
    .sort((a, b) => b.worth - a.worth)
/** The rows under the columns: they rise and fall with other money. */
export const ELSEWHERE = OTHERS
