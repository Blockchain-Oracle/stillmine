/**
 * Everything the front page shows, done for real on Testnet: an ordinary address with money on it has its old key
 * switched off, then is paid, pays, swaps, bridges, lends and borrows, buys Bitcoin and Ether, goes long, puts dollars
 * into the traders' pot and bets on a round. What happened is written down beside the page, with each transaction, so
 * nothing there is made up. The wallet in that page's phone is this very address. Run it again when Testnet has started
 * over. `node prove/front.ts`
 *
 * `node prove/front.ts teal <file>`: another real one, in that colour, for the page's pictures of all eight.
 */
import { writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { Account, Asset, Keypair, Operation, TransactionBuilder } from '@stellar/stellar-sdk'
import { inkOf, shapeOf } from '../../ui/src/wallet/shape.ts'
import { feeTo } from '../src/across/circle.ts'
import { coinContract, readAccount, send } from '../src/chain/index.ts'
import { address, i128, list, struct, u32 } from '../src/chain/value.ts'
import { LEND, NOETHER, type RoundCoin, STAND_INS, SWAP, USDC } from '../src/config/index.ts'
import type { Action, What } from '../src/flow/index.ts'
import { isRunning } from '../src/flow/index.ts'
import { newWords } from '../src/keys/words.ts'
import { fromUnits } from '../src/money.ts'
import { readAccount as holds } from '../src/read/index.ts'
import { closesAt, nextRound, type Side } from '../src/rounds/index.ts'
import { pricesNow } from '../src/trade/price.ts'
import { worstOf } from '../src/trade/sums.ts'
import { device } from './device.ts'
import { house } from './house.ts'
import { fund, log, must, net, ONE, stellar } from './kit.ts'

const [ink = 'yellow', file] = process.argv.slice(2)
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

/** Its face is the first thing anybody sees of us, so it's one that's wide open. Every address has one. */
function goodLooking() {
  for (;;) {
    const key = Keypair.random()
    const [its, { waves, deep, lean }] = [inkOf(key.publicKey()), shapeOf(key.publicKey())]
    if (its === ink && waves === 6 && deep > 0.18 && lean > 0.62 && lean < 0.8) return key
  }
}
const [key, bank, lender, ada] = await Promise.all([fund(goodLooking()), fund(), fund(), fund(), own.up()])
const owner = key.publicKey()
await Promise.all([
  does(key, [
    Operation.changeTrust({ asset: asset(usd.id) }),
    Operation.changeTrust({ asset: asset(theirs.id) }),
  ]),
  does(ada, [Operation.changeTrust({ asset: asset(usd.id) })]),
])
const HAS = '400'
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
for (let i = 0; i < 3 && me.w.get().phase === 'stopped'; i++) {
  log('F', `it stopped, and carries on ${JSON.stringify(me.w.get().stopped ?? '')}`)
  await me.w.carryOn()
}
must(`the old key is off ${JSON.stringify(me.w.get().stopped ?? '')}`, me.w.get().wallet?.owner === owner)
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

const [down, borrowed] = [500n, 60n]
const loan = await did({
  ...{ kind: 'earn', does: 'borrow', coin: theirs, amount: `${borrowed * ONE}` },
  down: { coin: xlm, amount: `${down * ONE}` },
} as What)

/** Somebody's address on Arc. The key to it is thrown away: nothing on a test network is worth anything. */
const there = `0x${Buffer.from(crypto.getRandomValues(new Uint8Array(20))).toString('hex')}`
const FAR = 12n * ONE
const out = await did({
  ...{ kind: 'out', coin: usd, amount: `${FAR}`, there: 'arc', to: there },
  fee: String(await feeTo('testnet', 'arc', false)),
} as What)

const PAID = '35'
const { hash: came } = await does(ada, [
  Operation.pathPaymentStrictReceive({
    ...{ sendAsset: Asset.native(), sendMax: '1000', destination: owner },
    ...{ destAsset: asset(usd.id), destAmount: PAID },
  }),
])
log('F', 'and somebody paid it', came)
await pause(4_000)
/** The market. Only our own address does this: the others are there for their colour. */
if (!file) {
  const paying = { way: { route: '', costs: '0', moves: SWAP.usual } }
  const market = NOETHER.testnet
  if (!market) throw new Error('No market for longs on Testnet')
  const margin = { id: market.coin, code: 'USDC' }
  const roomFor = async (coin: string) => {
    await me.w.change({ kind: 'coin', coin })
    must(`room for it (${JSON.stringify(me.w.get().change?.stopped ?? '')})`, !me.w.get().change?.stopped)
    await me.w.seen().catch(() => {})
    await pause(6_000)
  }
  for (const [i, code] of ['BTC', 'ETH'].entries()) {
    const into = { id: STAND_INS[i] as string, code }
    await roomFor(into.id)
    await did({
      ...{ kind: 'swap', coin: usd, into, amount: `${BigInt(60 - i * 20) * ONE}`, moves: 100 },
      ...{ gets: '0', least: '0', route: '' },
    })
  }
  await roomFor(margin.id)
  const at = (await pricesNow()).BTC
  if (!at) throw new Error('No price for Bitcoin')
  await did({
    ...{ kind: 'trade', by: 'noether', on: 'BTC', long: true, times: 2, does: 'open', coin: usd },
    ...{
      amount: `${55n * ONE}`,
      puts: `${50n * ONE}`,
      price: `${at}`,
      worst: `${worstOf(at, true)}`,
      ...paying,
    },
  } as What)
  await did({
    ...{ kind: 'earn', vault: 'pot', does: 'lend', coin: margin, amount: `${20n * ONE}` },
    pays: { coin: usd, amount: `${22n * ONE}`, route: '', costs: '0', moves: SWAP.usual },
  } as What)
  const seconds = () => Date.now() / 1_000
  const bets: [RoundCoin, Side][] = [
    ['BTC', 'up'],
    ['ETH', 'down'],
    ['XLM', 'up'],
  ]
  if (closesAt(nextRound('BTC', 5, seconds())) - seconds() < 90)
    await pause((closesAt(nextRound('BTC', 5, seconds())) - seconds() + 2) * 1_000)
  for (const [on, side] of bets)
    await did({
      ...{ kind: 'bet', round: nextRound(on, 5, seconds()), side, puts: `${5n * ONE}` },
      ...{ coin: usd, amount: `${5n * ONE}` },
    } as What)
}
/** A backup, so what its own page says about that is true. The words are thrown away with everything else here. */
await me.w.saveWords(newWords())

const record = <T>(at: string) => fetch(`${net.horizon}${at}`).then((r) => r.json() as Promise<T>)
/** When it landed, in Stellar's own words. */
const when = async (hash: string) =>
  (await record<{ created_at: string }>(`/transactions/${hash}`)).created_at
type Records = { master_key_weight?: number; created_at: string; transaction_hash: string }[]
const all = await record<{ _embedded?: { records: Records } }>(
  `/accounts/${owner}/operations?order=desc&limit=100`,
)
const off = all._embedded?.records.find((o) => o.master_key_weight === 0)
must('Stellar’s record says so too', !!off || !!file)

const units = (n: string | undefined) => fromUnits(BigInt(n ?? 0))
const { guard, key: name } = me.w.get().wallet ?? {}
const happened = {
  address: owner,
  // Both public: the contract that guards it, and the name its keys have there.
  ...{ guard, key: name },
  off: { at: off?.created_at, hash: off?.transaction_hash },
  holds: { at: new Date().toISOString(), xlm: await balance('native'), usdc: await balance(usd.id) },
  pay: { hash: paid.hash, at: await when(paid.hash), to: ada.publicKey(), left },
  swap: {
    ...{ hash: swapped.hash, at: await when(swapped.hash) },
    ...{ gets: units(swap.gets), least: units(swap.least), got: units(swapped.a.end?.got), after },
  },
  lend: { hash: lent.hash, at: await when(lent.hash), amount: '100' },
  borrow: { hash: loan.hash, at: await when(loan.hash), amount: `${borrowed}`, down: `${down}` },
  bridge: { hash: out.hash, at: await when(out.hash), to: there, there: 'arc', amount: `${FAR / ONE}` },
  paid: { hash: came, at: await when(came), by: ada.publicKey(), amount: PAID },
}
writeFileSync(
  file ? resolve(file) : join(import.meta.dirname, '../../../apps/web/src/front/happened.json'),
  `${JSON.stringify(happened, null, 2)}\n`,
)
console.log(JSON.stringify(happened, null, 2))
own.kill()
process.exit(0)
