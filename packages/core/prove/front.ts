/**
 * Everything the front page shows, done for real on testnet: an ordinary address with money on it has its old key
 * switched off, then pays, swaps and lends. What happened is written down beside the page, with each transaction, so
 * nothing there is made up. Run it again when the test network has started over. `node prove/front.ts`
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Account, Asset, type Keypair, Operation, TransactionBuilder } from '@stellar/stellar-sdk'
import { coinContract, readAccount, send } from '../src/chain/index.ts'
import { address, i128, list, struct, u32 } from '../src/chain/value.ts'
import { LEND, USDC } from '../src/config/index.ts'
import type { Action, What } from '../src/flow/index.ts'
import { isRunning } from '../src/flow/index.ts'
import { fromUnits } from '../src/money.ts'
import { readAccount as holds } from '../src/read/index.ts'
import { device } from './device.ts'
import { house } from './house.ts'
import { fund, log, must, net, ONE, stellar } from './kit.ts'

const own = house(Number(process.env.PORT ?? 8829))
const pause = (ms: number) => new Promise((d) => setTimeout(d, ms))
const [xlm, usd] = [
  { id: 'native', code: 'XLM' },
  { id: USDC.testnet, code: 'USDC' },
]
/** The pool has a test dollar of its own. */
const theirs = { id: LEND.testnet.borrows, code: 'USDC' }
const asset = (id: string) => new Asset(...(id.split(':') as [string, string]))

async function does(key: Keypair, operations: ReturnType<typeof Operation.payment>[], contract = false) {
  const { sequence } = await readAccount(stellar, key.publicKey())
  const t = new TransactionBuilder(new Account(key.publicKey(), sequence.toString()), {
    ...{ fee: '1000000', networkPassphrase: net.passphrase },
  }).setTimeout(60)
  for (const o of operations) t.addOperation(o)
  const ready = contract ? await stellar.ask((s) => s.prepareTransaction(t.build())) : t.build()
  ready.sign(key)
  return send(stellar, ready)
}

const [key, bank, lender, ada] = await Promise.all([fund(), fund(), fund(), fund(), own.up()])
const owner = key.publicKey()
await Promise.all([
  does(key, [
    Operation.changeTrust({ asset: asset(usd.id) }),
    Operation.changeTrust({ asset: asset(theirs.id) }),
  ]),
  does(ada, [Operation.changeTrust({ asset: asset(usd.id) })]),
])
const HAS = '240'
await does(bank, [
  Operation.pathPaymentStrictReceive({
    ...{ sendAsset: Asset.native(), sendMax: '5000', destination: owner },
    ...{ destAsset: asset(usd.id), destAmount: HAS },
  }),
])
{
  const { pool, borrows } = LEND.testnet
  const ask = (coin: string, units: bigint, request: number) =>
    struct({
      address: address(coinContract(coin, net.passphrase)),
      ...{ amount: i128(units), request_type: u32(request) },
    })
  const by = address(lender.publicKey())
  const args = [by, by, address(owner), list([ask('native', 1_000n * ONE, 2), ask(borrows, 100n * ONE, 4)])]
  await does(lender, [Operation.invokeContractFunction({ contract: pool, function: 'submit', args })], true)
}
log('F', `an ordinary address with 10,000 XLM and ${HAS} USDC`, owner)

const me = device(own.server, own.url)
await me.w.start()
await me.w.bring('testnet', { secret: key.secret() })
const found = await me.w.look(owner)
must('it’s ready to switch', found.owner === owner)
me.w.agree(owner, { dollars: true, leave: [] })
await me.w.create('testnet')
const began = Date.now()
await me.w.confirmKey()
must('the old key is off', me.w.get().wallet?.owner === owner)
log('F', `its old key went off in ${((Date.now() - began) / 1000).toFixed(1)} s`)

const now = (id: string) => me.w.get().actions.find((a) => a.id === id) as Action
const balance = async (coin: string) =>
  (await holds(net, owner)).coins.find((c) => c.id === coin)?.amount ?? '0'
async function did(what: What) {
  const p = await me.w.prepare(what)
  const t = Date.now()
  const id = await me.w.pay(p)
  while (isRunning(now(id))) await pause(50)
  const a = now(id)
  must(`it happened (${JSON.stringify(a.no)})`, a.state === 'done' && !!a.end?.hash)
  log('F', `${what.kind} in ${((Date.now() - t) / 1000).toFixed(1)} s`, a.end?.hash)
  // What's read next has to be newer than this.
  await pause(4_000)
  return { hash: a.end?.hash ?? '', a }
}

const paid = await did({ kind: 'send', to: ada.publicKey(), coin: usd, amount: `${20n * ONE}` })
const left = await balance(usd.id)
const swapped = await did({
  ...{ kind: 'swap', coin: xlm, into: usd, amount: `${500n * ONE}`, moves: 100 },
  ...{ gets: '0', least: '0', route: '' },
})
const swap = swapped.a.what as Extract<What, { kind: 'swap' }>
const after = { usdc: await balance(usd.id), xlm: await balance('native') }
const lent = await did({ kind: 'earn', does: 'lend', coin: theirs, amount: `${100n * ONE}` } as What)

const record = <T>(at: string) => fetch(`${net.horizon}${at}`).then((r) => r.json() as Promise<T>)
/** When it landed, in Stellar's own words. */
const when = async (hash: string) =>
  (await record<{ created_at: string }>(`/transactions/${hash}`)).created_at
const { _embedded } = await record<{
  _embedded: { records: { master_key_weight?: number; created_at: string; transaction_hash: string }[] }
}>(`/accounts/${owner}/operations?order=desc&limit=100`)
const off = _embedded.records.find((o) => o.master_key_weight === 0)
must('Stellar’s record says so too', !!off)

const units = (n: string | undefined) => fromUnits(BigInt(n ?? 0))
const happened = {
  address: owner,
  off: { at: off?.created_at, hash: off?.transaction_hash },
  holds: { at: new Date().toISOString(), xlm: await balance('native'), usdc: await balance(usd.id) },
  pay: { hash: paid.hash, at: await when(paid.hash), to: ada.publicKey(), left },
  swap: {
    ...{ hash: swapped.hash, at: await when(swapped.hash) },
    ...{ gets: units(swap.gets), least: units(swap.least), got: units(swapped.a.end?.got), after },
  },
  lend: { hash: lent.hash, at: await when(lent.hash) },
}
writeFileSync(
  join(import.meta.dirname, '../../../apps/web/src/front/happened.json'),
  `${JSON.stringify(happened, null, 2)}\n`,
)
console.log(JSON.stringify(happened, null, 2))
own.kill()
process.exit(0)
