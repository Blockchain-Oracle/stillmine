/**
 * Swapping from a protected address, on testnet, on the real exchange: XLM to dollars and back, then a price that ran
 * away before anyone signed, and after. `pnpm prove:swap`
 */
import { Account, Asset, Operation, type Transaction, TransactionBuilder } from '@stellar/stellar-sdk'
import { readAccount, send } from '../src/chain/index.ts'
import { USDC } from '../src/config/index.ts'
import type { Action, Swap } from '../src/flow/index.ts'
import { gave, isRunning, wayOn, whyFailed } from '../src/flow/index.ts'
import { readHistory } from '../src/read/home.ts'
import { readAccount as holds } from '../src/read/index.ts'
import { atLeast, swapTree } from '../src/swap/index.ts'
import { device } from './device.ts'
import { house } from './house.ts'
import { fund, log, must, net, ONE, stellar } from './kit.ts'

const own = house(Number(process.env.PORT ?? 8821))
const [bank] = await Promise.all([fund(), own.up()])
const pause = (ms: number) => new Promise((d) => setTimeout(d, ms))
const xlm = { id: 'native', code: 'XLM' }
const usd = { id: USDC.testnet, code: 'USDC' }

const me = device(own.server, own.url)
await me.w.start()
await me.w.create('testnet')
await me.w.confirmKey()
const { owner = '', guard = '' } = me.w.get().wallet ?? {}
must('a wallet', !!owner)
{
  const { sequence } = await readAccount(stellar, bank.publicKey())
  const t: Transaction = new TransactionBuilder(new Account(bank.publicKey(), sequence.toString()), {
    fee: '10000',
    networkPassphrase: net.passphrase,
  })
    .addOperation(Operation.payment({ destination: owner, asset: Asset.native(), amount: '500' }))
    .setTimeout(60)
    .build()
  t.sign(bank)
  await send(stellar, t)
}
log('S', 'a wallet with 500 XLM', owner)

const has = async (coin: string) =>
  Number((await holds(net, owner)).coins.find((c) => c.id === coin)?.amount ?? 0)
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9
async function soon(what: string, ok: () => Promise<boolean>) {
  for (let i = 0; i < 20; i++) {
    if (await ok().catch(() => false)) return
    await pause(1_000)
  }
  throw new Error(`Not true: ${what}`)
}
const now = (id: string) => me.w.get().actions.find((a) => a.id === id) as Action
async function over(id: string) {
  for (let i = 0; isRunning(now(id)) && i < 1_800; i++) await pause(100)
  return now(id)
}
const wants = (coin: Swap['coin'], into: Swap['into'], amount: bigint, moves = 100): Swap => ({
  ...{ kind: 'swap', coin, into, amount: String(amount), moves },
  ...{ gets: '0', least: '0', route: '' },
})

/** One way, and what it brought is what every place says. */
async function there(coin: Swap['coin'], into: Swap['into'], amount: bigint) {
  const [a, b] = await Promise.all([has(coin.id), has(into.id)])
  let t = Date.now()
  const way = await me.w.route({ give: coin.id, get: into.id, units: amount })
  must('there’s a way', !!way)
  const asked = Date.now() - t
  t = Date.now()
  const p = await me.w.prepare(wants(coin, into, amount))
  const what = p.what as Swap
  log(
    'S',
    `price in ${asked} ms, tried out in ${Date.now() - t} ms: ${what.gets}, exchange said ${way?.gets}`,
  )
  must('the least is 1% below', BigInt(what.least) === atLeast(BigInt(what.gets), 100))
  t = Date.now()
  const id = await me.w.pay(p)
  const done = await over(id)
  must(`it happened (${JSON.stringify({ ...done, job: undefined })})`, done.state === 'done')
  log('S', `${coin.code} to ${into.code} in ${((Date.now() - t) / 1000).toFixed(1)} s`, done.end?.hash)
  const got = Number(done.end?.got) / 1e7
  must(`at least the least (${got})`, got * 1e7 >= Number(what.least))
  await soon('one is less by just that', async () => near(await has(coin.id), a - Number(amount) / 1e7))
  await soon('and the other more', async () => near(await has(into.id), b + got))
  await soon('one row says both', async () => {
    const r = (await readHistory(net, owner)).rows.find((x) => x.hash === done.end?.hash)
    return (
      r?.kind === 'swapped' &&
      r.coin?.id === into.id &&
      near(Number(r.amount), got) &&
      r.gave?.coin.id === coin.id &&
      near(Number(r.gave.amount), Number(amount) / 1e7)
    )
  })
  return got
}
const got = await there(xlm, usd, 100n * ONE)
await there(usd, xlm, BigInt(Math.floor((got / 2) * 1e7)))

/** They say how much they get. All they have may go in, only what's needed does, and the rest is back at once. */
async function exactly(coin: Swap['coin'], into: Swap['into'], units: bigint) {
  const [a, b] = await Promise.all([has(coin.id), has(into.id)])
  const way = await me.w.route({ give: coin.id, get: into.id, units, exactly: true })
  must(`the exchange says what it costs (${way?.costs})`, !!way?.costs)
  const all = BigInt(Math.round((coin.id === 'native' ? a - 10 : a) * 1e7))
  const p = await me.w.prepare({ ...wants(coin, into, all), gets: `${units}`, costs: '0' })
  const what = p.what as Swap
  const [most, costs] = [BigInt(what.amount), BigInt(what.costs ?? 0)]
  log('S', `${units} of ${into.code} for ${costs}, at most ${most}`)
  must('the most is 1% above', most === (costs * 101n) / 100n)
  const done = await over(await me.w.pay(p))
  must(`it happened (${JSON.stringify({ ...done, job: undefined })})`, done.state === 'done')
  must('just that much came', done.end?.got === `${units}`)
  const paid = Number(gave(what, done.end)) / 1e7
  must(`never more than the most (${paid})`, paid * 1e7 <= Number(most))
  await soon('one is less by just what was paid', async () => near(await has(coin.id), a - paid))
  await soon('and the other more by just what they said', async () =>
    near(await has(into.id), b + Number(units) / 1e7),
  )
  await soon('the row says what was really paid', async () => {
    const r = (await readHistory(net, owner)).rows.find((x) => x.hash === done.end?.hash)
    return (
      r?.kind === 'swapped' &&
      near(Number(r.amount), Number(units) / 1e7) &&
      near(Number(r.gave?.amount), paid)
    )
  })
  log('S', `paid ${paid} ${coin.code}`, done.end?.hash)
}
await exactly(usd, xlm, 25n * ONE)
await exactly(xlm, usd, 2n * ONE)

// Nobody trades that much.
const none = await me.w.route({ give: 'native', get: USDC.testnet, units: 1n })
must('too little to swap has no way', none === undefined)
const strange = await me.w
  .prepare(wants(xlm, { id: `NOPE:${bank.publicKey()}`, code: 'NOPE' }, ONE))
  .catch((e) => e.reason?.code)
must(`a coin nobody trades says so (${strange})`, strange === 'no-route')

// The price ran away between reading and signing: the least is far above what it brings now.
const [before, dollars] = await Promise.all([has('native'), has(USDC.testnet)])
const p = await me.w.prepare(wants(xlm, usd, 50n * ONE))
const what = p.what as Swap
const high: Swap = { ...what, least: String(BigInt(what.gets) * 2n) }
const id = await me.w.pay({ ...p, what: high, tree: swapTree(net, { guard, what: high }, p.number) })
const failed = await over(id)
log('S', `refused in ${((failed.since - failed.at) / 1000).toFixed(1)} s: ${whyFailed(failed)}`)
must('it says the price moved', failed.state === 'failed' && whyFailed(failed) === 'price-moved')
must(`a new price is offered at once (${wayOn(failed, Date.now())})`, wayOn(failed, Date.now()) === 'price')
await pause(3_000)
must('nothing is gone', near(await has('native'), before) && near(await has(USDC.testnet), dollars))

// Again at the new price, with the same number. The old approval is still good, and can't do it twice.
const next = await me.w.prepare(wants(xlm, usd, 50n * ONE))
must('it keeps its number', Buffer.from(next.number.random).toString('hex') === id)
const t = Date.now()
const same = await me.w.pay(next)
must('the same action', same === id && me.w.get().actions.filter((a) => a.id === id).length === 1)
const second = await over(id)
must(`now it happened (${JSON.stringify(second.no)})`, second.state === 'done')
log('S', `the second try in ${((Date.now() - t) / 1000).toFixed(1)} s`, second.end?.hash)
await soon('fifty gone, once', async () => near(await has('native'), before - 50))
const third = await me.w.prepare(wants(xlm, usd, 50n * ONE))
must('and the next one is a new swap', Buffer.from(third.number.random).toString('hex') !== id)

log('S', 'all of it holds')
process.exit(0)
