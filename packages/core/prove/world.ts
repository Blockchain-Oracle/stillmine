/**
 * Somebody on the other side, for walking the app on testnet. Prints one JSON line.
 * `node prove/world.ts friend` a funded address · `taker` one that takes dollars too · `exchange` one that says it
 * needs a memo · `stone <to>` makes a collectible for someone · `pay <to> <XLM>` pays them, and says when Stellar
 * closed the block · `dollars <to> <USDC>` buys real test USDC for them on Stellar's own exchange.
 */
import {
  Account,
  Address,
  Asset,
  Keypair,
  Operation,
  TransactionBuilder,
  type xdr,
} from '@stellar/stellar-sdk'
import { readAccount, send } from '../src/chain/index.ts'
import { STONES, USDC } from '../src/config/index.ts'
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
if (what === 'taker') await act(Operation.changeTrust({ asset: DOLLAR }))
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
if (what === 'pay') {
  const { hash } = await act(Operation.payment({ destination: to, asset: Asset.native(), amount }))
  const r = await fetch(`${net.horizon}/transactions/${hash}`).then(
    (x) => x.json() as Promise<{ created_at: string }>,
  )
  say({ hash, closed: Date.parse(r.created_at) })
} else say({})
process.exit(0)
