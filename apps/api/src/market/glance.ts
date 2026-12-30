/**
 * What the widget on a phone's home screen shows. The phone asks for it by itself while our app is closed, so everything
 * is ready to be drawn: the amounts as they're read in that language and money, and the same lines as on our screens.
 */
import { type Glance, moved } from '@stillmine/core/market'
import { curve, pointsOf, wavesUnder } from '@stillmine/core/market/waves'
import { CURRENCIES, type Currency, type Rates, showPrice } from '@stillmine/core/prefs'
import { linkedThing, listedAt } from './read.ts'

/** As many as the largest one has room for. */
const MOST = 6
const THREADS = 8

const spoken = (l: string) => {
  try {
    return Intl.getCanonicalLocales(l)[0] ?? 'en-US'
  } catch {
    return 'en-US'
  }
}

export function glance(
  asked: { coins: string; money?: string; locale?: string },
  rates?: Rates,
): Glance | undefined {
  const at = listedAt()
  if (!at) return undefined
  const money = CURRENCIES.find((c) => c === asked.money) ?? ('USD' satisfies Currency)
  const locale = spoken(asked.locale ?? '')
  const change = new Intl.NumberFormat(locale, {
    ...{ style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'exceptZero' },
  })
  const all = [...new Set(asked.coins.split(','))].slice(0, MOST).flatMap((id) => linkedThing(id) ?? [])
  return {
    at,
    coins: all.map((t) => {
      const by = moved(t, '1D')
      const prices = [...t.line, t.usd]
      const [w, h] = [164, 66]
      const large = pointsOf(prices, w, h * 0.62, 5, 2)
      return {
        ...{
          id: t.id,
          name: t.name,
          code: t.code,
          tint: t.tint,
          price: showPrice(t.usd, money, rates, locale),
        },
        ...(by !== undefined && { change: change.format(by).replace('-', '−'), up: by >= 0 }),
        ...(t.line.length > 1 && { row: curve(pointsOf(prices, 76, 30)) }),
        // Only where one coin has the whole widget to itself.
        ...(t.line.length > 1 &&
          all.length === 1 && { line: curve(large), under: wavesUnder(large, h, THREADS) }),
      }
    }),
  }
}
