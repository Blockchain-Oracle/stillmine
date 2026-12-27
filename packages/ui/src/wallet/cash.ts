/** An amount typed in the coin, or in their own money. What's written down is always the coin. */
import { fromUnits } from '@stillmine/core/money'
import { moneyIn } from '@stillmine/core/prefs'
import { locale } from '@stillmine/core/say'
import { useState } from 'react'
import { useMoney } from './bindings.tsx'
import { useAmount } from './pay/typed.tsx'

export function useCash({
  amount,
  usd,
  keep = (units) => units,
  write,
}: {
  amount: string
  /** What one of the coin is worth. Without it there's only the coin to type in. */
  usd?: number | undefined
  /** What of it can go. */
  keep?: (units: bigint) => bigint
  write: (amount: string) => void
}) {
  const { currency, rates } = useMoney()
  const as = moneyIn(1, currency, rates)
  const rate = as.used === 'USD' ? 1 : rates?.of[as.used]
  /** One of the coin in their money. */
  const each = usd !== undefined && rate ? usd * rate : undefined
  const [cash, setCash] = useState<string>()
  if (cash !== undefined && (!each || (!amount && Number(cash) > 0))) setCash(undefined)
  const typed = useAmount(cash ?? amount, (text) => {
    if (cash === undefined || !each) return write(text)
    setCash(text)
    const units = BigInt(Math.floor((Number(text) / each) * 1e7))
    write(units > 0n ? fromUnits(keep(units)) : '')
  })
  const sign = new Intl.NumberFormat(locale(), as.format).formatToParts(0).find((p) => p.type === 'currency')
  return {
    ...{ typed, each },
    /** The money's name and its sign, while that's what they type. */
    money: as.used,
    sign: cash === undefined ? undefined : sign?.value,
    inCoin: () => setCash(undefined),
    put: (to: string) => {
      setCash(undefined)
      write(to)
    },
    /** The same amount, said the other way. */
    turn: (units: bigint) =>
      setCash(
        cash === undefined && each
          ? (Math.floor(Number(fromUnits(units)) * each * 100) / 100 || '').toString()
          : undefined,
      ),
  }
}
