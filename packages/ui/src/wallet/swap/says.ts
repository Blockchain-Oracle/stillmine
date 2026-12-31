/** What a swap brings, asked again for as long as somebody looks at it. */
import { t } from '@lingui/core/macro'
import { SWAP } from '@stillmine/core/config'
import type { Reason, Swap } from '@stillmine/core/flow'
import { locale } from '@stillmine/core/say'
import { isFair, loses, sample, tells } from '@stillmine/core/swap/check'
import { Happened, type Wallet, WouldFail } from '@stillmine/core/wallet'
import { fixOf, whyOf } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { useAroundWallet, useHome, useSaved } from '../bindings.tsx'

export const FRESH = {
  ...{ staleTime: SWAP.fresh, refetchInterval: SWAP.fresh, gcTime: 60_000 },
  retryDelay: 300,
  // A price is worth nothing tomorrow.
  meta: { passing: true },
}

interface Brings {
  gives: bigint
  gets: bigint
}
/**
 * What so much of one coin brings now. Every amount has an answer of its own, so an old one never takes the place of a
 * newer one. Until that's there, `data` is the last one for the same two coins: enough to say about how much.
 */
export function useRoute(
  give: string,
  get: string,
  units?: bigint,
  /** `units` is what they get then, and the answer says what that costs. */
  exactly = false,
) {
  const { wallet } = useAroundWallet()
  const { network } = useSaved()
  return useQuery({
    queryKey: [network, 'route', give, get, `${units}`, ...(exactly ? ['exactly'] : [])],
    queryFn: async ({ signal }): Promise<Brings | null> => {
      const way = await wallet.route({ give, get, units: units ?? 0n, exactly }, signal)
      return way ? { gives: BigInt(way.costs ?? units ?? 0), gets: BigInt(way.gets) } : null
    },
    enabled: !!units && give !== get,
    placeholderData: (last, of) =>
      of?.queryKey[2] === give && of.queryKey[3] === get ? (last ?? undefined) : undefined,
    ...FRESH,
    retry: 1,
  })
}

/**
 * The part of their money this price takes. A little of the same swap shows what the price is before theirs moves it.
 * That's still the exchange's own word, so it's held against two others, where coins are worth anything: what both cost
 * on the market, and what the same amount brings on Stellar's own. `alone`: nobody else has a price for them.
 */
export function useLost(give: string, get: string, b?: Brings) {
  const { wallet } = useAroundWallet()
  const { network } = useSaved()
  const { data: home } = useHome()
  const units = b && sample(b.gives)
  const { data, isLoading } = useRoute(give, get, units)
  const small = data?.gives === units ? (data ?? undefined) : undefined
  const [is, will] = [home?.prices[give]?.usd, home?.prices[get]?.usd]
  const real = network === 'mainnet'
  const worth = isFair(network, give, get) && is && will ? { give: is, get: will } : undefined
  const other = useQuery({
    queryKey: [network, 'elsewhere', give, get, `${b?.gives}`],
    queryFn: async ({ signal }) =>
      (await wallet.elsewhere({ give, get, units: b?.gives ?? 0n }, signal)) ?? null,
    enabled: real && !!b?.gives,
    ...FRESH,
    retry: 1,
  })
  const there = other.data ?? undefined
  const lost = b ? loses({ ...b, small, worth, there }) : 0
  /** How much of that their own amount does. */
  const own = b ? loses({ ...b, small }) : 0
  const waits = isLoading || other.isLoading
  return {
    ...{ lost, own, tells: tells(lost) },
    /** It's their own amount that moves it. */
    big: own >= SWAP.warns,
    waits,
    alone: real && !!b && !waits && !worth && !there && !other.isError,
    /** There may be another price, and it couldn't be read. */
    unheard: real && !!b && !waits && !worth && other.isError,
  }
}

/** Tried out on Stellar with their own coins. What comes back is exactly what they'd sign. */
export const trying = (
  wallet: Wallet,
  { network, owner }: { network: string; owner: string },
  what: Swap,
  /** One that stopped, whose number this one takes. An answer from before that is never used. */
  of?: string,
) => ({
  queryKey: [
    ...[network, owner, 'swap', what.coin.id, what.into.id, what.amount, what.moves, of ?? ''],
    // Said the other way round: how much they get.
    ...(what.costs === undefined ? [] : [what.gets]),
  ],
  queryFn: () => wallet.prepare(what, of),
  ...FRESH,
  // Its number belongs to its price, so two answers are never mixed.
  structuralSharing: false,
  retry: (n: number, e: Error) => n < 1 && !(e instanceof WouldFail || e instanceof Happened),
})

/** The same reasons as for a payment, but nobody is paid here, so some are said another way. */
export const whySwap = (no: Reason) =>
  no.code === 'not-accepted' ? t`This wallet can’t receive this coin` : whyOf(no)
export const fixSwap = (no: Reason) =>
  no.code === 'too-little'
    ? t`Swap less, or receive some first.`
    : no.code === 'not-accepted' || no.code === 'blocked'
      ? t`Choose another coin.`
      : fixOf(no)

/** One of a coin, in the other. When that's a tiny part, the other way round is the one that can be read. */
export function costs(give: string, get: string, { gives, gets }: Brings) {
  const is = Number(gets) / Number(gives)
  const turned = is > 0 && is < 0.001
  const [one, other, n] = turned ? [get, give, 1 / is] : [give, get, is]
  const said = new Intl.NumberFormat(
    locale(),
    n >= 1_000 ? { maximumFractionDigits: 0 } : { maximumSignificantDigits: 4 },
  ).format(n)
  return `1\u00a0${one} = ${said}\u00a0${other}`
}
