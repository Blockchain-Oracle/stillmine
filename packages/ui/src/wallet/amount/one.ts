/** An amount of one coin that lies somewhere, or that can be borrowed: up to so much of it, and all of it is one press. */
import { fromUnits } from '@stillmine/core/money'
import { ltr } from '@stillmine/core/say'
import { useState } from 'react'
import { useMoney } from '../bindings.tsx'
import { brief, codeOf } from '../pieces.tsx'
import { usdOf } from '../rounds/slips.ts'
import { digitsOf } from './pays.ts'
import { useWhole } from './rows.tsx'
import { type Ground, isOver, MONEY, press, type Sum, saysOf, unitsOf } from './sum.ts'

export interface OneOf {
  coin: { id: string; name: string; usd: number | undefined }
  /** All of it that can move now. */
  free: bigint
  quick: Ground['quick']
  /** What it opens on: one of the buttons, or an amount in the coin itself. */
  begins: number | 'max' | { text: string }
  /** There's nothing here, so every amount can only be looked at. */
  empty?: boolean
}

export function useOne({ coin, free, quick, begins, empty = false }: OneOf) {
  const { rate, parts } = useMoney()
  const whole = useWhole()
  const [sum, setSum] = useState<Sum>()
  const ground: Ground = {
    from: { id: coin.id, usd: coin.usd, free },
    other: coin.id === 'native' ? { id: coin.id, usd: coin.usd } : undefined,
    ...{ rate, places: digitsOf(parts(0).format), quick },
  }
  const none: Sum = { text: '', unit: MONEY }
  const s =
    sum ?? (typeof begins === 'object' ? { text: begins.text, unit: coin.id } : press(none, begins, ground))
  const { gives, gets } = saysOf(s, ground)
  // With nothing there, an amount is still worth something: it's only looked at.
  const units = gives ?? gets ?? (empty ? unitsOf(Number(s.text || 0) / (rate || 1) / (coin.usd || 1)) : 0n)
  const usd = usdOf(units) * (coin.usd ?? 0)
  const max = s.part === 'max'
  const over = !empty && isOver(s, ground)
  return {
    ...{ units, usd, max, over, sum: s },
    set: setSum,
    rows: (has: string) => ({
      ...{ of: s, ground, onSum: setSum, over, empty, has },
      same:
        s.unit === MONEY
          ? units
            ? { text: ltr(`${brief(fromUnits(units))} ${codeOf(coin.id)}`), about: coin.id === 'native' }
            : undefined
          : { text: whole(usd), real: usd * rate, about: false },
      coins: [{ id: coin.id, name: coin.name, units: free, usd: coin.usd }],
      ...{ now: coin.id, asks: '', fixed: true, list: false, onList: nothing, onCoin: nothing },
    }),
    key: `${units}${max ? ' all' : ''}`,
  }
}
const nothing = () => undefined
