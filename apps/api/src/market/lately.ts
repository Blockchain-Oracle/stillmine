/** A coin's last trades, small ones too. Only asked for coins of which our own record has hardly any. */
import { NETWORKS, USDC } from '@stillmine/core/config'
import type { Traded } from '@stillmine/core/market/facts'
import { polite } from './ask.ts'
import { hopOf, type Trade } from './trades.ts'

const stellar = polite(20)
const MOST = 60
/** Less than a cent is somebody's machine trying something. */
const LEAST = 0.01
const side = (name: string, id: string) => {
  const [code = '', issuer] = id.split(':')
  return id === 'native'
    ? `${name}_asset_type=native`
    : `${name}_asset_type=credit_alphanum${code.length > 4 ? 12 : 4}&${name}_asset_code=${code}&${name}_asset_issuer=${issuer}`
}

/** `xlm`: what one of those costs. Trades for anything else have no price anybody could check. */
export async function lately(coin: string, xlm: number | undefined): Promise<Traded[]> {
  const pairs = [
    ...(coin === 'native' || !xlm ? [] : [['native', xlm] as const]),
    ...(coin === USDC.mainnet ? [] : [[USDC.mainnet, 1] as const]),
  ]
  const all = await Promise.all(
    pairs.map(async ([other, worth]) => {
      const query = `trades?${side('base', coin)}&${side('counter', other)}&order=desc&limit=${MOST}`
      const { _embedded } = await stellar.json<{ _embedded: { records: Trade[] } }>(
        `${NETWORKS.mainnet.horizon}/${query}`,
      )
      return _embedded.records.flatMap((t): Traded[] => {
        const h = hopOf(t)
        if (!h) return []
        const bought = h.bought === coin
        const usd = (Number(bought ? h.gave : h.got) / 1e7) * worth
        if (usd < LEAST) return []
        const units = Number(bought ? h.got : h.gave) / 1e7
        return [{ at: h.at, who: h.who, bought, units, usd: Math.round(usd * 100) / 100, op: String(h.op) }]
      })
    }),
  )
  return all
    .flat()
    .sort((a, b) => b.at - a.at)
    .slice(0, MOST)
}
