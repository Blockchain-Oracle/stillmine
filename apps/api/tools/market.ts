/**
 * Our market on Testnet, made once: the coins that stand in for Bitcoin, Ether and the euro, a pool for each coin and
 * for the dollars of Noether and Blend, and the money for them. Nothing is made twice, so it can be started again after it stopped halfway, or when Testnet starts
 * over. What it prints goes into `OUR_POOLS` in `packages/core/src/config`. `RUNNER_SECRET` has to be in `.env`.
 */
import { Operation } from '@stellar/stellar-sdk'
import { asset, connect, contractKey, makeContract, readAccount } from '@stillmine/core/chain'
import { BLEND_DOLLAR, NETWORKS, NOETHER_DOLLAR, USDC } from '@stillmine/core/config'
import { fromUnits } from '@stillmine/core/money'
import { readAccount as holds } from '@stillmine/core/read'
import { Acts } from '../src/runner/account.ts'
import { runnerKeys } from '../src/runner/keys.ts'
import { exchange } from '../src/runner/pools.ts'
import { poolsOf, sell } from '../src/runner/refill.ts'

const secret = process.env.RUNNER_SECRET
if (!secret) throw new Error('RUNNER_SECRET isn’t set')
const net = NETWORKS.testnet
const stellar = connect(net)
const keys = runnerKeys(secret)
const [market, coins] = [new Acts(stellar, keys.market), new Acts(stellar, keys.coins)]
const ex = exchange(net)
const say = (what: string, more: unknown = '') => console.log(what, more)

const DOLLAR = USDC.testnet
const AQUA = 'AQUA:GAHPYWLK6YRN7CVYZOO4H3VDRZ7PVF5UJGLZCSPAEIKJE2XSWF5LAGER'
const STAND_INS = ['BTC', 'ETH', 'EURC'].map((code) => `${code}:${coins.address}`)
const UNIT = 10_000_000n
/** What we want to have: half of it stands in the pools, and the other half keeps their prices. */
const DOLLARS = 60_000n * UNIT
const LUMENS = 260_000n * UNIT

const has = market.has
say('market', market.address)
say('coins', coins.address)
const xlm = (await readAccount(stellar, market.address).catch(() => undefined))?.xlm ?? 0n
if (!(await readAccount(stellar, coins.address).catch(() => undefined))) await coins.collect(0)
if (xlm < 10_000n * UNIT) await market.collect(5)

const trusts = new Set((await holds(net, market.address)).coins.map((c) => c.id))
const missing = [DOLLAR, NOETHER_DOLLAR, BLEND_DOLLAR, AQUA, ...STAND_INS].filter((id) => !trusts.has(id))
if (missing.length) await market.do(missing.map((id) => Operation.changeTrust({ asset: asset(id) })))

for (const id of STAND_INS) {
  const { entries } = await stellar.ask((s) => s.getLedgerEntries(contractKey(id, net.passphrase)))
  if (!entries.length) {
    await coins.make((n) => makeContract(stellar, coins.key, n, id))
    say('contract', id)
  }
}

const sold = async (get: string, units: bigint) =>
  say(
    `sold ${fromUnits(units)} XLM for ${fromUnits(await sell(market, 'native', get, units))} ${get.split(':')[0]}`,
  )

while ((await has(DOLLAR)) < DOLLARS) {
  const lumens = await has('native')
  if (lumens < 60_000n * UNIT) say('collected', await market.collect(10))
  else await sold(DOLLAR, 50_000n * UNIT)
}
while ((await has('native')) < LUMENS) say('collected', await market.collect(10))
if ((await has(AQUA)) < 5n * UNIT) await sold(AQUA, 100n * UNIT)

for (const id of ['native', NOETHER_DOLLAR, BLEND_DOLLAR, ...STAND_INS]) {
  const pair = [id, DOLLAR]
  const kinds = await Promise.all(
    (await poolsOf(market, pair)).map(async (p) => ({
      ...p,
      about: await market.ask<{ fee: number; pool_type: string }>({
        ...{ contract: p.pool, function: 'get_info', args: [], inside: [] },
      }),
    })),
  )
  const ours = kinds.find((p) => p.about.pool_type === 'concentrated' && p.about.fee === 10)
  if (ours) {
    say(`'${id}': { pool: '${ours.pool}', index: '${ours.index}' },`)
    continue
  }
  const made = await market.call(ex.make(market.address, pair))
  say(`made a pool for ${id}`, made.hash)
  const its = (await poolsOf(market, pair)).find((p) => !kinds.some((k) => k.pool === p.pool))
  say(`'${id}': { pool: '${its?.pool}', index: '${its?.index}' },`)
}
process.exit(0)
