/** What the pool brings and costs, in money, and what trying one of its actions out says. */
import { t } from '@lingui/core/macro'
import { TIME } from '@stillmine/core/config'
import type { Earn, Reason } from '@stillmine/core/flow'
import { fromUnits } from '@stillmine/core/money'
import { ltr } from '@stillmine/core/say'
import { Happened, type Wallet, WouldFail } from '@stillmine/core/wallet'
import { fixOf, whyOf } from '@stillmine/core/words'
import { useHome, useMoney, useSaved } from '../bindings.tsx'
import { brief, codeOf } from '../pieces.tsx'

/** So much of a coin, for a year at today's rate. In the coin itself when nobody has a price for it. */
export function useYearly() {
  const { data: home } = useHome()
  const { money } = useMoney()
  return (units: bigint, coin: string, rate: number) => {
    const a = Number(fromUnits(units)) * rate
    const price = home?.prices[coin]?.usd
    return price === undefined ? ltr(`${brief(a.toFixed(7))}\u00a0${codeOf(coin)}`) : money(a * price)
  }
}

/** What XLM is at now. On test money the pool goes by a price of its own, so it says whose that is. */
export function useToday() {
  const { network } = useSaved()
  const { price } = useMoney()
  return (usd: number) =>
    network === 'mainnet'
      ? { line: t`Today it’s ${price(usd)}.`, short: t`Today ${price(usd)}` }
      : { line: t`In the Testnet pool it’s ${price(usd)}.`, short: t`${price(usd)} in the Testnet pool` }
}

/** Tried out on Stellar with their own coins. What comes back is exactly what they'd sign. */
export const trying = (
  wallet: Wallet,
  { network, owner }: { network: string; owner: string },
  what: Earn,
  /** One that stopped, whose number this one takes. An answer from before that is never used. */
  of?: string,
) => ({
  queryKey: [network, owner, 'earn', JSON.stringify(what), of ?? ''],
  queryFn: () => wallet.prepare(what, of),
  ...{ staleTime: TIME.prepared, refetchInterval: TIME.prepared, gcTime: 60_000, retryDelay: 300 },
  meta: { passing: true },
  // Its number belongs to what was tried, so two answers are never mixed.
  structuralSharing: false,
  retry: (n: number, e: Error) => n < 1 && !(e instanceof WouldFail || e instanceof Happened),
})

/** The same reasons as for a payment, but nobody is paid here, so some are said another way. */
export const whyEarn = (no: Reason) =>
  no.code === 'not-accepted' ? t`This wallet can’t receive this coin` : whyOf(no)
export const fixEarn = (no: Reason) =>
  no.code === 'too-little'
    ? t`Try a smaller amount, or receive some first.`
    : no.code === 'not-accepted' || no.code === 'blocked'
      ? undefined
      : fixOf(no)
