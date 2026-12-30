/**
 * Somebody on the other side, for walking the app on testnet. Prints one JSON line.
 * `node prove/world.ts friend` a funded address · `taker` one that takes dollars too · `exchange` one that says it
 * needs a memo · `stone <to>` makes a collectible for someone · `pay <to> <XLM>` pays them, and says when Stellar
 * closed the block · `dollars <to> <USDC>` buys real test USDC for them on Stellar's own exchange · `lend-dollars <to>
 * <USDC>` borrows the pool's own dollars there and gives them away · `push - <XLM>`
 * swaps that much where we swap once a line comes in, so the price moves, says so, and puts it back half a minute later.
 */
import {
  Account,
  Address,
  Asset,
  Keypair,
  nativeToScVal,
  Operation,
  TransactionBuilder,
  xdr,
} from '@stellar/stellar-sdk'
import { coinContract, readAccount, send } from '../src/chain/index.ts'
import { address, i128, list, struct, u32 } from '../src/chain/value.ts'
import { EXCHANGE, LEND, STONES, USDC } from '../src/config/index.ts'
import { toUnits } from '../src/money.ts'
import { readAccount as holds } from '../src/read/index.ts'
import { findRoute } from '../src/swap/index.ts'
import { fund, net, stellar } from './kit.ts'

const [what, to = '', amount = '3'] = process.argv.slice(2)
const key = await fund(Keypair.random())
async function act(operation: xdr.Operation, contract = false) {
  const { sequence } = await readAccount(stellar, key.publicKey())
  const draft = new TransactionBuilder(new Account(key.publicKey(), sequence.toString()), {
    fee: '1000000',
    networkPassphrase: net.passphrase,
  })
    .addOperation(operation)
    .setTimeout(60)
    .build()
  const ready = contract ? await stellar.ask((s) => s.prepareTransaction(draft)) : draft
  ready.sign(key)
  return send(stellar, ready)
}
const say = (o: object) => console.log(JSON.stringify({ address: key.publicKey(), ...o }))

const DOLLAR = new Asset('USDC', USDC.testnet.split(':')[1])
if (what === 'taker' || what === 'push') await act(Operation.changeTrust({ asset: DOLLAR }))
if (what === 'exchange') await act(Operation.manageData({ name: 'config.memo_required', value: '1' }))
if (what === 'stone') {
  const mint = { contract: STONES.testnet ?? '', function: 'mint', args: [new Address(to).toScVal()] }
  await act(Operation.invokeContractFunction(mint), true)
}
if (what === 'dollars')
  await act(
    Operation.pathPaymentStrictReceive({
      ...{ sendAsset: Asset.native(), sendMax: '5000', destination: to },
      ...{ destAsset: DOLLAR, destAmount: amount },
    }),
  )
if (what === 'lend-dollars') {
  const ask = (coin: string, units: bigint, does: number) =>
    struct({
      address: address(coinContract(coin, net.passphrase)),
      ...{ amount: i128(units), request_type: u32(does) },
    })
  const { pool: contract, borrows } = LEND.testnet
  const units = BigInt(amount) * 10_000_000n
  const by = address(key.publicKey())
  const args = [by, by, address(to), list([ask('native', units * 10n, 2), ask(borrows, units, 4)])]
  await act(Operation.invokeContractFunction({ contract, function: 'submit', args }), true)
}
if (what === 'push') {
  // The pool that fifty go through. A bigger swap may find itself another one.
  const way = await findRoute(stellar, { give: 'native', get: USDC.testnet, units: 500_000_000n })
  if (!way) throw new Error('no way')
  const [pool] = xdr.ScVal.fromXdr(way.route, 'base64').value as xdr.ScVal[]
  if (!pool) throw new Error('no pool')
  const [inside, which] = pool.value as [xdr.ScVal, xdr.ScVal]
  const coin = (id: string) => new Address(coinContract(id, net.passphrase)).toScVal()
  const swap = (give: string, get: string, units: bigint) => {
    const args = [
      new Address(key.publicKey()).toScVal(),
      xdr.ScVal.scvVec([xdr.ScVal.scvVec([inside, which, coin(get)])]),
      coin(give),
      nativeToScVal(units, { type: 'u128' }),
      nativeToScVal(1n, { type: 'u128' }),
    ]
    const { router: contract } = EXCHANGE.testnet
    return act(Operation.invokeContractFunction({ contract, function: 'swap_chained', args }), true)
  }
  // Its first line says it's ready, and it goes when it's told to.
  say({ ready: true })
  await new Promise((d) => process.stdin.once('data', d))
  await swap('native', USDC.testnet, BigInt(amount) * 10_000_000n)
  say({ pushed: true })
  await new Promise((d) => setTimeout(d, 30_000))
  const has = (await holds(net, key.publicKey())).coins.find((c) => c.id === USDC.testnet)?.amount ?? '0'
  await swap(USDC.testnet, 'native', toUnits(has))
}
if (what === 'pay') {
  const { hash } = await act(Operation.payment({ destination: to, asset: Asset.native(), amount }))
  const r = await fetch(`${net.horizon}/transactions/${hash}`).then(
    (x) => x.json() as Promise<{ created_at: string }>,
  )
  say({ hash, closed: Date.parse(r.created_at) })
} else say({})
process.exit(0)
