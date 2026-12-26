/** What a page about another network asks, and how it says what came of it. */
import { t } from '@lingui/core/macro'
import { OtherError } from '@stillmine/core/across/bring'
import { feeTo, lasts, wayIn } from '@stillmine/core/across/circle'
import { holds } from '@stillmine/core/across/other'
import type { NetworkId, OtherId } from '@stillmine/core/config'
import { ACROSS } from '@stillmine/core/config/others'
import { fromUnits } from '@stillmine/core/money'
import { ltr } from '@stillmine/core/say'
import { brief, exact } from '../pieces.tsx'

export const dollars = (units: bigint | string) => ltr(`${exact(units)}\u00a0USDC`)
/** While they're still typing. The page they say yes on has every digit. */
export const nearly = (units: bigint) => ltr(`${brief(fromUnits(units))}\u00a0USDC`)

const FRESH = {
  ...{ staleTime: ACROSS.fresh, gcTime: 60_000, retry: 1, retryDelay: 300 },
  // What it costs today is worth nothing tomorrow, and what's in somebody's other wallet isn't ours to keep.
  meta: { passing: true },
}
/** What Circle takes for handing dollars over there. */
export const feeQuery = (network: NetworkId, there: OtherId) => ({
  queryKey: [network, 'fee-to', there],
  queryFn: ({ signal }: { signal: AbortSignal }) => feeTo(network, there, signal),
  ...{ refetchInterval: ACROSS.fresh, ...FRESH },
})
/** What an address has on one of them. */
export const holdsQuery = (network: NetworkId, at: OtherId, by: string) => ({
  queryKey: [network, 'holds', at, by],
  queryFn: ({ signal }: { signal: AbortSignal }) => holds(network, at, by, signal),
  ...{ refetchInterval: ACROSS.fresh, ...FRESH },
})
/** How so much would come in, and what of it Circle keeps. */
export const wayQuery = (network: NetworkId, from: OtherId, units: bigint) => ({
  queryKey: [network, 'way-in', from, `${units}`],
  queryFn: ({ signal }: { signal: AbortSignal }) => wayIn(network, from, units, signal),
  ...{ refetchInterval: ACROSS.fresh, ...FRESH },
})

/** There are only two answers to how long it takes: seconds, or until their network can't change its mind. */
export const isSoon = (from: OtherId, quick: boolean) => lasts(from, quick) < 60
export const inAbout = (soon: boolean) => (soon ? t`In about 30 seconds` : t`In about 20 minutes`)

/** Why their other wallet didn't do it. `place`: the network it was asked for, and what its own fees are paid in. */
export function whyNot(e: unknown, name: string, place = '', fuel = ''): string {
  switch (e instanceof OtherError ? e.why : 'other') {
    case 'no':
      return t`You said no in ${name}. Nothing was sent.`
    case 'asking':
      return t`${name} is asking you already. Open it, and answer there.`
    case 'elsewhere':
      return t`${name} stayed on another network. Switch it to ${place}, then try again.`
    case 'changed':
      return t`${name} shows another address now. Look at it again, then try once more.`
    case 'gone':
      return t`${name} has let go of the connection. Nothing was sent.`
    case 'fuel':
      return t`There isn’t enough ${fuel} on ${place} for its own fee. Nothing was sent.`
    case 'limit':
      return t`That’s as many as we can bring over in a day. Nothing was sent. Try again tomorrow.`
    case 'server':
      return t`Couldn’t reach our server. Nothing was sent.`
    case 'slow':
      return t`${place} is very busy. Nothing was sent. Try again in a few minutes.`
    default:
      return t`${name} couldn’t do it. Nothing was sent.`
  }
}
