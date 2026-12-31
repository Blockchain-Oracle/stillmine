/**
 * The dollars of Noether and Blend on Testnet. Each gives every address up to a thousand a day, so a few small accounts of
 * ours ask once a day and hand theirs on to our market. That's what stands on the other side of the pools where Circle's
 * dollar is changed into them.
 */
import { Operation, type Transaction, TransactionBuilder } from '@stellar/stellar-sdk'
import { asset } from '@stillmine/core/chain'
import { BLEND_DOLLAR, NOETHER_DOLLAR, OUR_POOLS } from '@stillmine/core/config'
import { fromUnits } from '@stillmine/core/money'
import { readAccount } from '@stillmine/core/read'
import { log } from '../log.ts'
import { Acts } from './account.ts'
import type { RunnerKeys } from './keys.ts'

const NOETHER = 'https://testnet.noether.exchange/api/faucet/claim'
const BLEND = 'https://ewqw4hx7oa.execute-api.us-east-1.amazonaws.com/getAssets?userId='
const AMOUNT = 1_000
const HOUR = 60 * 60_000
/** After it gave, and after it didn't. */
const [DAY, AGAIN] = [24.2 * HOUR, HOUR]
const WAIT = 30_000

/** Nothing more today. */
class Spent extends Error {}

export function gifts(market: Acts, keys: RunnerKeys) {
  const { stellar } = market
  const { network } = stellar
  const givers = keys.givers.map((k) => new Acts(stellar, k))
  /** When each may be asked for again. */
  const next = new Map<string, number>()

  /** Noether sends it, once there's a place for it. */
  async function fromNoether(who: Acts) {
    const { coins } = await readAccount(network, who.address)
    if (!coins.some((c) => c.id === NOETHER_DOLLAR))
      await who.do([Operation.changeTrust({ asset: asset(NOETHER_DOLLAR) })])
    const r = await fetch(NOETHER, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ address: who.address, amount: AMOUNT }),
      signal: AbortSignal.timeout(WAIT),
    })
    const said = (await r.json().catch(() => ({}))) as { success?: boolean; error?: string }
    if (!said.success) throw new Error(String(said.error ?? r.status))
  }
  /** Blend hands over a transaction it has signed already. All it may ask of us is a place for its own coins. */
  async function fromBlend(who: Acts) {
    const r = await fetch(BLEND + who.address, { signal: AbortSignal.timeout(WAIT) })
    if (!r.ok) throw new Error(`${r.status}`)
    const said = (await r.text()).trim().replaceAll('"', '')
    const tx = TransactionBuilder.fromXdr(said, network.passphrase) as Transaction
    // This address had its share today, and then what it hands over does nothing.
    if (!tx.operations.length) throw new Spent()
    const theirs = tx.source
    const isPlain = tx.operations.every((o) => {
      const by = o.source ?? theirs
      return by === who.address ? o.type === 'changeTrust' : by === theirs && o.type === 'payment'
    })
    if (theirs === who.address || !isPlain) throw new Error('It asks for more than a place')
    tx.sign(who.key)
    await who.make(async () => tx)
  }
  const FROM: Record<string, (who: Acts) => Promise<void>> = {
    [NOETHER_DOLLAR]: fromNoether,
    [BLEND_DOLLAR]: fromBlend,
  }
  const wanted = Object.keys(FROM).filter((id) => id in (OUR_POOLS[network.id] ?? {}))

  async function ask(who: Acts, id: string): Promise<bigint> {
    await who.collect(0)
    await FROM[id]?.(who)
    const has = await who.has(id)
    if (has > 0n)
      await who.do([
        Operation.payment({ destination: market.address, asset: asset(id), amount: fromUnits(has) }),
      ])
    return has
  }

  /** What it did, if anything. */
  return async (): Promise<string | undefined> => {
    const all = wanted.flatMap((id) => givers.map((who) => ({ id, who, key: id + who.address })))
    const one = all.find(({ key }) => (next.get(key) ?? 0) < Date.now())
    if (!one) return undefined
    const { id, who, key } = one
    next.set(key, Date.now() + AGAIN)
    try {
      const got = await ask(who, id)
      next.set(key, Date.now() + DAY)
      return `was given ${fromUnits(got)} ${id === BLEND_DOLLAR ? 'of Blend’s' : 'of Noether’s'} dollars`
    } catch (e) {
      if (e instanceof Spent) {
        next.set(key, Date.now() + DAY)
        return undefined
      }
      log('our-market-gift', { of: id.split(':')[1], why: String((e as Error)?.message ?? e).slice(0, 200) })
      return undefined
    }
  }
}
