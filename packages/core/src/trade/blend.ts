/** Lumens, long or short, with a loan from Blend: what the guard asks of the small contract that holds one person's trade. */
import { coinContract, pocketAddress, pocketCalls, pocketsCalls } from '../chain/index.ts'
import { type Network, POCKETS } from '../config/index.ts'
import type { Trade } from '../flow/action.ts'
import type { Calls } from './noether.ts'

export const pocketsAt = (network: Pick<Network, 'id'>) => {
  const its = POCKETS[network.id]
  if (!its) throw new Error('There are no pockets on this network')
  return its
}
export const pocketOf = (
  network: Pick<Network, 'id' | 'passphrase'>,
  who: { owner: string; guard: string },
) => pocketAddress({ pockets: pocketsAt(network).at, ...who, passphrase: network.passphrase })

/** What a loan is paid back in: dollars for a long, and Lumens for a short. */
export const owedIn = (network: Pick<Network, 'passphrase'>, long: boolean, dollars: string) =>
  long ? dollars : coinContract('native', network.passphrase)

/** The first time, it's made on the way there. */
export function pocketTrades(
  network: Pick<Network, 'id' | 'passphrase'>,
  { owner, guard, what, dollars }: { owner: string; guard: string; what: Trade; dollars: string },
): Calls {
  const { at, pool } = pocketsAt(network)
  const mine = pocketCalls(pocketOf(network, { owner, guard }), guard)
  const [number, version] = [Number(what.id ?? 0), what.version ?? 0]
  const [puts, least] = [BigInt(what.puts ?? 0), BigInt(what.least ?? 0)]
  const brings = BigInt(what.brings ?? 0)
  const ask = () => {
    if (what.does === 'open')
      return mine.open({ long: what.long, times: what.times, amount: puts, least, pool, dollar: dollars })
    if (what.does === 'add') return mine.add({ number, version, amount: puts, dollar: dollars })
    if (what.does === 'close')
      return mine.close({
        ...{ number, version, part: what.part ?? 100, least, pool },
        ...(brings > 0n && { brought: { coin: owedIn(network, what.long, dollars), amount: brings } }),
      })
    const [stop, profit] = [BigInt(what.stop ?? 0), BigInt(what.profit ?? 0)]
    return mine.set({ number, version, stop, profit, follow: what.follow ?? 0 })
  }
  const call = ask()
  return { calls: [...(what.first ? [pocketsCalls(at).make(owner, guard)] : []), call], inside: call.inside }
}
