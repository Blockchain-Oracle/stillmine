/**
 * Puts the test collection on testnet and prints its address for `src/config`. It has no owner, so any account can do
 * it, and nothing has to be kept. Run after `stellar contract build` in `contracts/collection`.
 */
import { readFileSync } from 'node:fs'
import {
  Account,
  Address,
  hash,
  Operation,
  scValToNative,
  TransactionBuilder,
  type xdr,
} from '@stellar/stellar-sdk'
import { hex, readAccount, send } from '../src/chain/index.ts'
import { fund, log, net, stellar } from './kit.ts'

const code = readFileSync(
  new URL('../../../contracts/collection/target/wasm32v1-none/release/collection.wasm', import.meta.url),
)
const payer = await fund()
async function act(operation: xdr.Operation) {
  const { sequence } = await readAccount(stellar, payer.publicKey())
  const draft = new TransactionBuilder(new Account(payer.publicKey(), sequence.toString()), {
    fee: '1000000',
    networkPassphrase: net.passphrase,
  })
    .addOperation(operation)
    .setTimeout(60)
    .build()
  const ready = await stellar.ask((s) => s.prepareTransaction(draft))
  ready.sign(payer)
  return send(stellar, ready)
}
await act(Operation.uploadContractWasm({ wasm: code }))
const made = await act(
  Operation.createCustomContract({ address: new Address(payer.publicKey()), wasmHash: hash(code) }),
)
log('S', 'code', hex(hash(code)))
log('S', 'the collection', made.value && String(scValToNative(made.value)))
process.exit(0)
