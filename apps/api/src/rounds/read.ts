/** Reads what happens to rounds on Stellar, and Reflector's prices with it: one question for both. */
import { scValToNative } from '@stellar/stellar-sdk'
import type { Stellar } from '@stillmine/core/chain'
import { ORACLE, ROUND, ROUNDS, type RoundCoin } from '@stillmine/core/config'
import type { Went } from '@stillmine/core/rounds/check'
import { dollarsOf } from '@stillmine/core/rounds/read'
import { following, type Told } from '../following.ts'
import { type Heard, KEPT, roundOf } from './table.ts'

const WENT: (Went | undefined)[] = [undefined, 'up', 'down', 'back']
type Event = Pick<Told, 'topic' | 'value' | 'txHash' | 'contractId'>

/** What one event means. Nothing for those we don't need. */
export function heardIn(e: Event, at: { rounds: string; oracle: string }): Heard[] {
  const by = String(e.contractId)
  const topics = e.topic.map((t) => scValToNative(t) as unknown)
  if (by === at.oracle) {
    if (topics[1] !== 'update') return []
    const time = Number(BigInt(topics[2] as bigint) / 1_000n)
    const said = (scValToNative(e.value) as { update_data?: [string, bigint][] }).update_data ?? []
    return said.flatMap(([name, price]) =>
      Object.hasOwn(ROUND.coins, name)
        ? [{ type: 'price' as const, coin: name as RoundCoin, at: time, usd: dollarsOf(BigInt(price)) }]
        : [],
    )
  }
  if (by !== at.rounds) return []
  const said = scValToNative(e.value) as Record<string, unknown>
  const text = (key: string) => String(said[key])
  const round = roundOf(topics[0] === 'ended' ? topics[1] : said.round)
  if (!round) return []
  const [who, went] = [String(topics[1]), WENT[Number(said.went)]]
  if (topics[0] === 'bet')
    return [
      {
        ...{ type: 'bet', round, who, to: text('to'), up: text('up'), down: text('down') },
        pot: [text('pot_up'), text('pot_down')],
      },
    ]
  if (topics[0] === 'ended' && went) return [{ type: 'ended', round, went }]
  if (topics[0] === 'paid' && went)
    return [{ type: 'paid', round, who, got: text('got'), went, hash: e.txHash }]
  return []
}

/** `since`: how many seconds back it starts. */
export function reading(stellar: Stellar, since = KEPT) {
  const its = ROUNDS[stellar.network.id]
  if (!its) return undefined
  const at = { rounds: its.at, oracle: ORACLE[stellar.network.id] }
  const filters = [{ type: 'contract' as const, contractIds: [at.rounds, at.oracle] }]
  return following(stellar, { filters, since, means: (e) => heardIn(e, at) })
}
