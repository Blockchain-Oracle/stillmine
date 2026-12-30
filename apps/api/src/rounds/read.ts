/** Reads what happens to rounds on Stellar, and Reflector's prices with it: one question for both. */
import { type rpc, scValToNative } from '@stellar/stellar-sdk'
import type { Stellar } from '@stillmine/core/chain'
import { ORACLE, ROUND, ROUNDS, type RoundCoin } from '@stillmine/core/config'
import type { Went } from '@stillmine/core/rounds/check'
import { dollarsOf } from '@stillmine/core/rounds/read'
import { type Heard, KEPT, roundOf } from './table.ts'

const PAGE = 1_000
/** Seconds a block takes on average, and a little less, so the beginning is never missed. */
const BLOCK = 4.8
const WENT: (Went | undefined)[] = [undefined, 'up', 'down', 'back']
type Event = Pick<rpc.Api.EventResponse, 'topic' | 'value' | 'txHash'> & { contractId?: unknown }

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

/** The block a bookmark stands in. */
const blockOf = (cursor: string) => Number(BigInt(cursor.split('-')[0] ?? 0) >> 32n)

/**
 * `next()` answers what's new since the last time. The first time that's the last days, in as many questions as it takes,
 * and so it is again when its place is forgotten: `first` says that everything known before is told once more. `since`:
 * how many seconds back it starts.
 */
export function reading(stellar: Stellar, since = KEPT) {
  const its = ROUNDS[stellar.network.id]
  if (!its) return undefined
  const at = { rounds: its.at, oracle: ORACLE[stellar.network.id] }
  let cursor: string | undefined
  let first = true
  /** Read, and not handed on yet: a question after it failed. */
  let held: Heard[] = []
  const beginning = async () => {
    const [{ sequence }, { oldestLedger }] = await Promise.all([
      stellar.ask((s) => s.getLatestLedger()),
      stellar.ask((s) => s.getHealth()),
    ])
    return Math.max(sequence - Math.ceil(since / BLOCK), oldestLedger + 100)
  }
  async function page() {
    const from = cursor ? { cursor } : { startLedger: await beginning() }
    const filters: rpc.Api.EventFilter[] = [{ type: 'contract', contractIds: [at.rounds, at.oracle] }]
    try {
      return await stellar.ask((s) => s.getEvents({ ...(from as { cursor: string }), filters, limit: PAGE }))
    } catch (e) {
      // A place it no longer remembers. The next time starts over.
      if (cursor && /start|range|cursor/i.test(String((e as Error)?.message ?? JSON.stringify(e)))) {
        cursor = undefined
        first = true
        held = []
      }
      throw e
    }
  }
  return {
    async next(): Promise<{ list: Heard[]; first: boolean }> {
      for (;;) {
        const r = await page()
        for (const e of r.events) held.push(...heardIn(e, at))
        const stands = cursor === r.cursor
        cursor = r.cursor
        // It looks through a part of its blocks at a time, so a page with nothing on it isn't the end.
        if (r.events.length < PAGE && (stands || blockOf(cursor) >= r.latestLedger - 1)) {
          const said = { list: held, first }
          held = []
          first = false
          return said
        }
      }
    },
  }
}
