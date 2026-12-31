/** What somebody pays with when money goes into a trade: the market's own dollars, Circle's, or Lumens. */
import { t } from '@lingui/core/macro'
import { ORDER, SWAP, USDC } from '@stillmine/core/config'
import type { Trade } from '@stillmine/core/flow'
import { type By, dollarIn, dollarsFor } from '@stillmine/core/trade/check'
import { useGoes } from '../amount/pays.ts'
import { useSaved } from '../bindings.tsx'

export function usePays(by: By, quick: readonly number[], least: bigint, said?: string) {
  const { network } = useSaved()
  const id = dollarIn(network, by)
  const name = id === USDC[network] ? 'USD Coin' : t`Noether’s own dollar`
  // At Zenex every order costs a cent, and closing is one too.
  const keeps = by === 'zenex' ? ORDER.costs + ORDER.spare : 0n
  const it = useGoes({ own: { id, name, usd: 1 }, quick, least, said, keeps })
  const { puts, pays } = it
  /** The part of a trade that says who pays, and how much at most. */
  const paid: Pick<Trade, 'coin' | 'amount' | 'puts' | 'way'> = {
    coin: { id: pays.id, code: pays.code },
    ...{
      amount: `${pays.own ? dollarsFor({ by, does: 'open', puts: `${puts}` }) : pays.units}`,
      puts: `${puts}`,
    },
    ...(!pays.own && { way: { route: '', costs: '0', moves: SWAP.usual } }),
  }
  return { ...it, paid }
}
