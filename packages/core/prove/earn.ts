/**
 * Lending and borrowing from a protected address, on testnet, at the real pool: XLM is put down and dollars borrowed,
 * those are lent and taken out, too much is refused with the reason, and everything is paid back and brought home.
 * `pnpm prove:earn`
 */
import { Account, Asset, Operation, type Transaction, TransactionBuilder } from '@stellar/stellar-sdk'
import { coinContract, dryRun, readAccount, send } from '../src/chain/index.ts'
import { address, i128, list, read, struct, u32 } from '../src/chain/value.ts'
import { EARN, LEND, SWAP } from '../src/config/index.ts'
import {
  hasAny,
  type PoolNow,
  poolCoin,
  poolPrices,
  readPool,
  rewardIds,
  rewards,
} from '../src/earn/index.ts'
import type { Action, Earn } from '../src/flow/index.ts'
import { isRunning, whyFailed } from '../src/flow/index.ts'
import { readHistory } from '../src/read/home.ts'
import { readAccount as holds } from '../src/read/index.ts'
import { device } from './device.ts'
import { house } from './house.ts'
import { fund, log, must, net, ONE, Payer, stellar } from './kit.ts'

const own = house(Number(process.env.PORT ?? 8822))
const [bank] = await Promise.all([fund(), own.up()])
const pause = (ms: number) => new Promise((d) => setTimeout(d, ms))
const xlm = { id: 'native', code: 'XLM' }
const usd = { id: LEND.testnet.borrows, code: 'USDC' }

const asks = async <T>(name: string, ...args: string[]) => {
  const said = await dryRun(stellar, bank.publicKey(), {
    ...{ contract: LEND.testnet.pool, function: name, args: args.map((a) => address(a)), inside: [] },
  })
  return read<T>(said.result?.retval as never)
}
{
  const pool = await readPool(net)
  for (const c of pool.coins)
    log('E', `${c.code}: ${JSON.stringify(c, (_, v) => (typeof v === 'bigint' ? String(v) : v))}`)
  log('E', 'prices', JSON.stringify(await poolPrices(stellar, pool.oracle, ['native', usd.id])))
}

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
    .addOperation(Operation.payment({ destination: owner, asset: Asset.native(), amount: '1000' }))
    .setTimeout(60)
    .build()
  t.sign(bank)
  await send(stellar, t)
}
const blnd = { id: LEND.testnet.reward, code: 'BLND' }
for (const c of [usd, blnd]) await me.w.change({ kind: 'coin', coin: c.id })
log('E', 'a wallet with 1,000 XLM and room for the pool’s two coins', owner)

const has = async (coin: string) => {
  const c = (await holds(net, owner)).coins.find((x) => x.id === coin)
  return BigInt(Math.round(Number(c?.amount ?? 0) * 1e7))
}
const now = (id: string) => me.w.get().actions.find((a) => a.id === id) as Action
async function over(id: string) {
  for (let i = 0; isRunning(now(id)) && i < 1_800; i++) await pause(100)
  return now(id)
}
async function does(what: Omit<Earn, 'kind'>) {
  const t = Date.now()
  const p = await me.w.prepare({ kind: 'earn', ...what })
  const tried = Date.now() - t
  const s = Date.now()
  const done = await over(await me.w.pay(p))
  must(`${what.does} (${JSON.stringify(done.no)})`, done.state === 'done')
  const took = ((Date.now() - s) / 1000).toFixed(1)
  log('E', `${what.does}: tried out in ${tried} ms, done in ${took} s, got ${done.end?.got}`, done.end?.hash)
  return { got: BigInt(done.end?.got ?? 0), said: BigInt((p.what as Earn).amount) }
}
/** What the pool holds of theirs, once this device's servers have caught up. */
async function pool(ok: (p: Required<PoolNow>['mine']) => boolean, what: string) {
  for (let i = 0; i < 20; i++) {
    const p = await readPool(net, guard)
    if (p.mine && ok(p.mine)) return p
    await pause(700)
  }
  throw new Error(`Not true: ${what}`)
}
const refused = (what: Omit<Earn, 'kind'>) =>
  me.w.prepare({ kind: 'earn', ...what }).then(
    () => 'went',
    (e) => e.reason?.code ?? String(e),
  )
/** Interest comes by the second, and on Testnet it's a lot. */
const near = (a = 0n, b = 0n) => (a > b ? a - b : b - a) <= b / 10_000n

const [free, dollars] = [await has('native'), await has(usd.id)]
must('nothing to begin with', dollars === 0n)
const why = await refused({
  does: 'borrow',
  coin: usd,
  amount: `${500n * ONE}`,
  down: { coin: xlm, amount: `${400n * ONE}` },
})
must(`too much is refused, and says why (${why})`, why === 'too-much')
const poor = await refused({ does: 'lend', coin: usd, amount: `${ONE}` })
must(`lending what they don’t have (${poor})`, poor === 'too-little')

const loan = await does({
  does: 'borrow',
  coin: usd,
  amount: `${50n * ONE}`,
  down: { coin: xlm, amount: `${400n * ONE}` },
})
must('exactly that much came', loan.got === 50n * ONE && (await has(usd.id)) === 50n * ONE)
must('and exactly that much was put down', (await has('native')) === free - 400n * ONE)
await pool((m) => near(m.down.native, 400n * ONE) && near(m.owed[usd.id], 50n * ONE), 'the pool holds it')

{
  // Our own sums beside the pool's, which count today's interest too.
  const [ours, shares, ...kept] = await Promise.all([
    readPool(net, guard),
    asks<{ collateral: Record<string, bigint>; liabilities: Record<string, bigint> }>('get_positions', guard),
    ...[xlm.id, usd.id].map((id) =>
      asks<{ data: { b_rate: bigint; d_rate: bigint } }>('get_reserve', coinContract(id, net.passphrase)),
    ),
  ])
  const index = (id: string) => `${poolCoin(ours, id)?.index}`
  const down = ((shares.collateral[index(xlm.id)] ?? 0n) * (kept[0]?.data.b_rate ?? 0n)) / 10n ** 12n
  const owed = ((shares.liabilities[index(usd.id)] ?? 0n) * (kept[1]?.data.d_rate ?? 0n)) / 10n ** 12n
  const [d, o] = [ours.mine?.down.native ?? 0n, ours.mine?.owed[usd.id] ?? 0n]
  log('E', `put down: we say ${d}, the pool ${down}. Owed: we say ${o}, the pool ${owed}`)
  const off = (a: bigint, b: bigint) => (a > b ? a - b : b - a)
  // What ten seconds bring at these rates.
  must('ours and theirs are seconds apart', off(down, d) < 2_500n && off(owed, o) < 60n)
}

// The pool itself would give these back, and leave the loan a hair from being sold. We don't.
const risky = await refused({ does: 'take-back', coin: xlm, amount: `${230n * ONE}` })
must(`taking back so much that it’s nearly sold (${risky})`, risky === 'too-much')
{
  const first = await me.w.pay(
    await me.w.prepare({ kind: 'earn', does: 'put-down', coin: xlm, amount: `${10n * ONE}` }),
  )
  const second = await refused({ does: 'take-back', coin: xlm, amount: `${ONE}` })
  must(`a second one waits for the first (${second})`, second === 'one-first')
  must('and the first one lands', (await over(first)).state === 'done')
  await does({ does: 'take-back', coin: xlm, amount: `${10n * ONE}` })
}

await does({ does: 'lend', coin: usd, amount: `${30n * ONE}` })
const p = await pool((m) => near(m.lent[usd.id], 30n * ONE), 'it’s lent')
must('and it isn’t behind the loan', p.mine?.down[usd.id] === 0n)
await does({ does: 'take-out', coin: usd, amount: `${10n * ONE}` })
const rest = await does({ does: 'take-out', coin: usd, amount: '0', all: true })
must(
  `all of the rest came, as it said (${rest.said}, ${rest.got})`,
  rest.got >= rest.said && near(rest.got, 20n * ONE),
)

// The same with Lumens: the exchange makes the pool's own coin out of them, in the step that lends it.
const paying = (most: bigint) => ({
  pays: { coin: xlm, amount: `${most}`, route: '', costs: '0', moves: SWAP.usual },
})
{
  const [before, loose] = [await has('native'), await has(usd.id)]
  const p = await me.w.prepare({
    ...{ kind: 'earn', does: 'lend', coin: usd, amount: `${12n * ONE}` },
    ...paying(before - 50n * ONE),
  })
  const { costs = '0', amount: most = '0' } = (p.what as Earn).pays ?? {}
  const done = await over(await me.w.pay(p))
  must(`lending with XLM (${JSON.stringify(done.no)})`, done.state === 'done')
  await pool((m) => near(m.lent[usd.id], 12n * ONE), 'it’s lent, all of it')
  const left = await has('native')
  const went = before - left
  log('E', `lent $12 with XLM: said ${costs}, at most ${most}, went ${went}`, done.end?.hash)
  must('it cost what was said, or less than the most', went > 0n && went <= BigInt(most))
  must('the ending says so too', BigInt(most) - BigInt(done.end?.spare ?? 0) === went)
  must('and nothing else moved', (await has(usd.id)) === loose)
  await does({ does: 'take-out', coin: usd, amount: '0', all: true })
  const bit = await does({ does: 'pay-back', coin: usd, amount: `${5n * ONE}`, ...paying(left - 50n * ONE) })
  must(`five dollars of the loan were paid with XLM (${bit.got})`, (await has('native')) < left)
  await pool((m) => near(m.owed[usd.id], 45n * ONE), 'they owe that much less')
  const { rows } = await readHistory(net, owner)
  for (const r of rows.filter((r) => r.kind === 'earn' && r.into)) log('E', `Activity: ${JSON.stringify(r)}`)
  must('Activity knows both', rows.filter((r) => r.kind === 'earn' && r.into).length === 2)
}

await does({ does: 'put-down', coin: xlm, amount: `${50n * ONE}` })
const stuck = await refused({ does: 'take-back', coin: xlm, amount: '0', all: true })
must(`what’s behind a loan stays there (${stuck})`, stuck === 'too-much')
await does({ does: 'take-back', coin: xlm, amount: `${50n * ONE}` })

const q = await pool((m) => near(m.down.native, 400n * ONE), 'it’s back')
log('E', `rewards: ${await rewards(stellar, guard, rewardIds(q))}`)

// Whoever borrows owes a speck more a moment later. Somebody else sends them ten dollars, borrowed there too.
{
  const ask = (coin: string, units: bigint, does: number) =>
    struct({
      address: address(coinContract(coin, net.passphrase)),
      amount: i128(units),
      request_type: u32(does),
    })
  const by = address(bank.publicKey())
  const args = [by, by, address(owner), list([ask('native', 100n * ONE, 2), ask(usd.id, 10n * ONE, 4)])]
  const call = { contract: LEND.testnet.pool, function: 'submit', args, inside: [] }
  const { result } = await dryRun(stellar, bank.publicKey(), call)
  await new Payer(bank).call(call, result?.auth)
}
for (let i = 0; i < 10 && (await has(usd.id)) < 55n * ONE; i++) await pause(700)

const r = await readPool(net, guard)
const owed = r.mine?.owed[usd.id] ?? 0n
const spare = (owed * BigInt(Math.round(EARN.spare * 1e6))) / 1_000_000n + 1n
const mine = await has(usd.id)
const back = await does({ does: 'pay-back', coin: usd, amount: `${owed + spare}`, all: true })
must(`what was too much came back (${back.got} of ${spare})`, back.got > 0n && back.got <= spare)
must('and only what they owed is gone', near(mine - (await has(usd.id)), owed))
const home = await does({ does: 'take-back', coin: xlm, amount: '0', all: true })
must(`all their XLM came back, with what it earned (${home.got})`, home.got >= 400n * ONE)

// Both at once: a new loan, paid back whole with Lumens, and the Lumens behind it come home in the same step.
for (const way of ['its own coin', 'Lumens'] as const) {
  const down = { coin: xlm, amount: `${200n * ONE}` }
  await does({ does: 'borrow', coin: usd, amount: `${20n * ONE}`, down })
  const p = await pool((m) => near(m.owed[usd.id], 20n * ONE), 'the new loan is there')
  const [owes, stood] = [p.mine?.owed[usd.id] ?? 0n, p.mine?.down.native ?? 0n]
  const amount = `${owes + (owes * BigInt(Math.round(EARN.spare * 1e6))) / 1_000_000n + 1n}`
  const was = [await has('native'), await has(usd.id)] as const
  await does({
    ...{ does: 'pay-back', coin: usd, amount, all: true, home: { coin: xlm, amount: `${stood}` } },
    ...(way === 'Lumens' && paying(was[0] - 50n * ONE)),
  })
  const [xlmNow, usdNow] = [await has('native'), await has(usd.id)]
  log('E', `paid with ${way}: Lumens ${was[0]} to ${xlmNow}, dollars ${was[1]} to ${usdNow}`)
  must('the Lumens behind it are home', xlmNow > was[0] && xlmNow <= was[0] + stood + ONE)
  must('and the loan took its dollars', way === 'Lumens' ? usdNow >= was[1] : near(was[1] - usdNow, owes))
  for (let i = 0; i < 10 && hasAny(await readPool(net, guard)); i++) await pause(700)
  must('nothing is owed, and nothing stands behind it', !hasAny(await readPool(net, guard)))
  const row = (await readHistory(net, owner)).rows.find((r) => r.kind === 'earn' && r.home)
  log('E', `Activity: ${JSON.stringify(row)}`)
  must('Activity says both', !!row?.home && Number(row.home.amount) >= 200)
}
// Everything is home, and what they earned is still there for them.
for (let i = 0; i < 10 && hasAny(await readPool(net, guard)); i++) await pause(700)
const ids = rewardIds(await readPool(net, guard))
// Blend pays on top whenever it decides to. While it doesn't, asking for it would change nothing, so it isn't offered.
if (await rewards(stellar, guard, ids)) {
  const reward = await does({ does: 'collect', coin: blnd, amount: '0', ids })
  must('the reward is theirs', reward.got > 0n && (await has(blnd.id)) === reward.got)
} else log('E', 'the pool pays nothing on top today, so there was nothing to collect')
for (let i = 0; i < 10 && hasAny(await readPool(net, guard)); i++) await pause(700)
must('nothing of theirs is left there', !hasAny(await readPool(net, guard)))
const failed = me.w.get().actions.filter((a) => a.state === 'failed')
must(`nothing failed on the way (${failed.map(whyFailed)})`, !failed.length)
log('E', 'all of it holds')
process.exit(0)
