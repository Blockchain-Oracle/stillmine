/**
 * The traders' pot, for real: money goes in paid with another coin, the pot keeps it for half an hour, and then all of
 * it comes out again. Its shares stay with the person's guard the whole time.
 * `pnpm prove:pot`
 */
import { Account, Asset, Operation, type Transaction, TransactionBuilder } from '@stellar/stellar-sdk'
import { readAccount, send } from '../src/chain/index.ts'
import { SWAP, VAULTS } from '../src/config/index.ts'
import { readVaults } from '../src/earn/index.ts'
import type { Action, Earn } from '../src/flow/index.ts'
import { isRunning } from '../src/flow/index.ts'
import { readHistory } from '../src/read/home.ts'
import { readAccount as holds } from '../src/read/index.ts'
import { device } from './device.ts'
import { house } from './house.ts'
import { fund, log, must, net, ONE, stellar } from './kit.ts'

const its = VAULTS.testnet?.pot
if (!its) throw new Error('No pot on Testnet')
const own = house(Number(process.env.PORT ?? 8823))
const [bank] = await Promise.all([fund(), own.up()])
const pause = (ms: number) => new Promise((d) => setTimeout(d, ms))
const xlm = { id: 'native', code: 'XLM' }
const usd = { id: its.coin, code: 'USDC' }

const me = device(own.server, own.url)
await me.w.start()
await me.w.create('testnet')
await me.w.confirmKey()
const { owner = '', guard = '' } = me.w.get().wallet ?? {}
must('a wallet', !!owner)
{
  const { sequence } = await readAccount(stellar, bank.publicKey())
  const t: Transaction = new TransactionBuilder(new Account(bank.publicKey(), sequence.toString()), {
    ...{ fee: '10000', networkPassphrase: net.passphrase },
  })
    .addOperation(Operation.payment({ destination: owner, asset: Asset.native(), amount: '500' }))
    .setTimeout(60)
    .build()
  t.sign(bank)
  await send(stellar, t)
}
await me.w.change({ kind: 'coin', coin: usd.id })
log('P', 'a wallet with 500 XLM and room for the pot’s dollar', owner)

const has = async (coin: string) =>
  BigInt(Math.round(Number((await holds(net, owner)).coins.find((x) => x.id === coin)?.amount ?? 0) * 1e7))
const now = (id: string) => me.w.get().actions.find((a) => a.id === id) as Action
async function does(what: Omit<Earn, 'kind' | 'vault' | 'coin'>) {
  const [t, p] = [Date.now(), await me.w.prepare({ kind: 'earn', vault: 'pot', coin: usd, ...what })]
  const [s, id] = [Date.now(), await me.w.pay(p)]
  for (let i = 0; isRunning(now(id)) && i < 1_800; i++) await pause(100)
  const done = now(id)
  must(`${what.does} (${JSON.stringify(done.no)})`, done.state === 'done')
  log(
    'P',
    `${what.does}: tried in ${s - t} ms, done in ${((Date.now() - s) / 1000).toFixed(1)} s`,
    done.end?.hash,
  )
  return { ...done, what: p.what as Earn }
}
const pot = async (ok: (shares: bigint) => boolean) => {
  for (let i = 0; i < 20; i++) {
    const v = (await readVaults(net, guard)).find((x) => x.id === 'pot')
    if (v && ok(v.shares)) return v
    await pause(700)
  }
  throw new Error('The pot says something else')
}

const before = await has('native')
const lent = await does({
  ...{ does: 'lend', amount: `${12n * ONE}` },
  pays: { coin: xlm, amount: `${before - 50n * ONE}`, route: '', costs: '0', moves: SWAP.usual },
})
const inside = await pot((n) => n > 0n)
log('P', `$12 for ${before - (await has('native'))} of ${lent.what.pays?.amount}, worth ${inside.mine} now`)
must('at least the shares it said', inside.shares >= BigInt(lent.what.shares ?? 0))
must('worth what went in, less what the pot keeps both ways', inside.mine > (1185n * ONE) / 100n)
must('all of the dollars went in', (await has(usd.id)) === 0n)

const wait = await me.w
  .prepare({ kind: 'earn', vault: 'pot', coin: usd, does: 'take-out', amount: `${ONE}` })
  .then(
    () => 'went',
    (e) => e.reason?.code ?? String(e),
  )
must(`nothing comes out yet (${wait})`, wait === 'too-soon')
const from = (inside.from ?? 0) * 1_000
must('and it says from when', from > Date.now() && from < Date.now() + 1_900_000)
log('P', `waiting until ${new Date(from).toISOString()}`)
await pause(from - Date.now() + 15_000)

const some = await does({ does: 'take-out', amount: `${4n * ONE}` })
must(`about four dollars came (${some.end?.got})`, BigInt(some.end?.got ?? 0) >= (398n * ONE) / 100n)
const left = await pot((n) => n < inside.shares)
const all = await does({ does: 'take-out', amount: '0', all: true })
const home = await has(usd.id)
must(`all of the rest (${left.mine} said, ${home} home)`, home >= (1180n * ONE) / 100n)
await pot((n) => n === 0n)
must('it said about what came', BigInt(all.what.gets ?? 0) - BigInt(all.end?.got ?? 0) < ONE / 10n)
const { rows } = await readHistory(net, owner)
const mine = rows.filter((r) => r.kind === 'earn')
for (const r of mine) log('P', `Activity: ${JSON.stringify(r)}`)
must('Activity knows all three', mine.length === 3 && mine.every((r) => r.vault === 'pot'))
log('P', 'all of it holds')
own.kill()
process.exit(0)
