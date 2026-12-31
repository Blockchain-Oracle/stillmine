/** How prices and amounts are written on a round's page. A price changes every second, so it has only the digits that say something. */
import { time } from '@stillmine/core/read/view'
import { placesAt, placesOfWay } from '@stillmine/core/rounds/turns'
import { locale, ltr } from '@stillmine/core/say'
import { useMemo } from 'react'
import { useWhole } from '../amount/rows.tsx'
import { useMoney } from '../bindings.tsx'

export function useWritten() {
  const { rate, written, bare, money } = useMoney()
  return useMemo(() => {
    const is = (usd: number) => [usd * rate, placesAt(usd * rate)] as const
    return {
      rate,
      price: (usd: number) => written(...is(usd)),
      /** The same without a sign, for the graph's side. */
      bare: (usd: number) => bare(...is(usd)),
      /** How far a price that stands at `of` went. A small way of a large price gets its cents back. */
      far: (by: number, of: number) => {
        const n = Math.abs(by) * rate
        return written(n, placesOfWay(n, of * rate))
      },
      /** An amount to the cent. */
      money,
    }
  }, [rate, written, bare, money])
}

/** Amounts of a bet: whole when they are, and "about" while others can still join. */
export function useSums() {
  const { money } = useMoney()
  const whole = useWhole()
  return {
    money,
    whole,
    /** What it would bring. Until betting closes it's only about that, so from ten dollars on it has no cents. */
    brings: (usd: number, about: boolean) => (about ? whole(usd >= 10 ? Math.round(usd) : usd) : money(usd)),
  }
}

const made = new Map<string, Intl.DateTimeFormat>()
const written = (how: Intl.DateTimeFormatOptions, at: number) => {
  const key = `${locale()}${Object.keys(how).join()}`
  const is = made.get(key) ?? new Intl.DateTimeFormat(locale(), how)
  made.set(key, is)
  return is.format(at * 1_000)
}
/** Times here are in seconds. */
export const clockAt = (at: number) => time(at * 1_000)
export const secondAt = (at: number) => written({ hour: 'numeric', minute: '2-digit', second: '2-digit' }, at)
/** "Thu 15:55", for a round that takes a day. */
export const dayAt = (at: number) => `${written({ weekday: 'short' }, at)} ${clockAt(at)}`

/** The number that follows a side: "1.4×". */
export const times = (n: number) =>
  ltr(`${new Intl.NumberFormat(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n)}×`)
