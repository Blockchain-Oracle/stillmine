/** News about trades, from the collector's program to whoever tells people. */
import type { TradeNews } from './run.ts'

const hears = new Set<(m: TradeNews) => void>()
export const tradeNews = {
  hear(m: { kind?: unknown }) {
    if (m?.kind === 'ended' || m?.kind === 'near') for (const f of hears) f(m as TradeNews)
  },
  each: (f: (m: TradeNews) => void) => void hears.add(f),
}
