/**
 * What a coin's page is about. Everything on the one list has its prices and facts from there, whichever network the
 * wallet is on. A coin that isn't on it, which anybody can make, has what this network and the public lists say about it.
 */
import { STAND_INS } from '@stillmine/core/config'
import { buyOf, linked, type Thing } from '@stillmine/core/market'
import type { Facts } from '@stillmine/core/market/facts'
import { readCoin } from '@stillmine/core/read/assets'
import { type Held, holdings } from '@stillmine/core/read/holdings'
import { realCoin } from '@stillmine/core/read/price'
import { short } from '@stillmine/core/words'
import { useMemo } from 'react'
import { useHome, useMaker, useMarket, useSaved, useWallet } from '../bindings.tsx'
import { useFound } from '../coin-asks.ts'
import { codeOf } from '../pieces.tsx'
import { useCoinName } from '../swap/coins-there.ts'

/** A coin nobody knows has no colour of its own. */
const GREY = '#85837c'

export interface Subject {
  it: Thing
  /** It's on the one list. */
  listed: boolean
  /** It has a price, from wherever. */
  priced: boolean
  /** What it's called on the network this wallet is on. Missing: it isn't there. */
  here: string | undefined
  /** It's on Stellar, only not on this network. */
  elsewhere: boolean
  /** The one here is ours, made on Testnet for trying things out. */
  standIn: boolean
  /** What they have of it. */
  mine: Held | undefined
  /** The one whose name this one uses, made by somebody else. */
  copies: Thing | undefined
}

/** Nothing: nobody knows yet, and `waits` says whether somebody still could. */
export function useSubject(id: string): { of?: Subject; waits: boolean } {
  const { network } = useSaved()
  const { actions } = useWallet()
  const { data: home } = useHome()
  const market = useMarket()
  const named = useCoinName()
  const maker = useMaker()
  const things = market.data?.things
  const real = realCoin(network, id) ?? id
  const found = things && linked(things, real)
  const asset = id === 'native' ? { code: 'XLM', issuer: undefined } : readCoin(id)
  const own = !found && !!asset && (id === 'native' || !!asset.issuer)
  // Without the list a coin of theirs still opens, because this network knows enough about it. Only not before the
  // list had its chance: it has everything, and a page that changes under a finger is worse than a moment's wait.
  const asked = market.isError || market.fetchStatus === 'paused'
  const waits = !things && (!asked || !home?.coins.some((c) => c.id === id))
  const of = useMemo((): Subject | undefined => {
    const mine = home && holdings(home, actions)
    if (found) {
      const buys = buyOf(found, network)
      const here = buys === 'elsewhere' ? undefined : buys
      return {
        ...{ it: found, listed: true, priced: found.usd > 0, here, elsewhere: buys === 'elsewhere' },
        standIn: STAND_INS.some((made) => made === here),
        mine: here ? mine?.find((h) => h.id === here) : undefined,
        copies: undefined,
      }
    }
    if (!own || waits) return undefined
    const code = codeOf(id)
    const price = home?.prices[id]
    const issuer = id.split(':')[1] ?? ''
    const by = issuer && maker({ id, issuer })
    const before = price?.day === undefined ? null : price.usd / (1 + price.day)
    return {
      it: {
        ...{ id, code, on: id, name: named(id) ?? code, kind: 'coin', tint: GREY },
        ...{ usd: price?.usd ?? 0, ago: [null, before, null, null, null], line: [], volume: 0 },
        ...(by && by !== short(issuer) && { by }),
      },
      ...{ listed: false, priced: !!price, here: id, elsewhere: false, standIn: false },
      mine: mine?.find((h) => h.id === id),
      copies: named(id) ? undefined : things?.find((t) => t.by && t.code === code),
    }
  }, [found, own, waits, home, actions, network, id, named, maker, things])
  return { ...(of && { of }), waits: waits && (own || !market.isError) }
}

/** What Stellar itself says about a coin that's on none of our lists. */
export function useOwnFacts(id: string, wanted: boolean): Facts | undefined {
  const { data } = useFound(id, wanted && id !== 'native')
  return useMemo(() => {
    const is = data?.find((c) => c.id === id)
    if (!data) return undefined
    return is
      ? { rules: { freezes: is.freezes, takes: !!is.takes, same: 0, also: [] } }
      : ({} satisfies Facts)
  }, [data, id])
}
