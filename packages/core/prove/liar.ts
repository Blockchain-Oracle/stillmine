/** The contract that lies, on the test network. Built first: `stellar contract build` in `contracts/liar`. */
import { readFileSync } from 'node:fs'
import {
  Account,
  Address,
  hash,
  type Keypair,
  Operation,
  TransactionBuilder,
  type xdr,
} from '@stellar/stellar-sdk'
import { readAccount, send } from '../src/chain/index.ts'
import { net, stellar } from './kit.ts'

/** One transaction by an ordinary account that does a single thing with a contract. */
export async function act(by: Keypair, operation: xdr.Operation) {
  const { sequence } = await readAccount(stellar, by.publicKey())
  const draft = new TransactionBuilder(new Account(by.publicKey(), sequence.toString()), {
    fee: '1000000',
    networkPassphrase: net.passphrase,
  })
    .addOperation(operation)
    .setTimeout(60)
    .build()
  const ready = await stellar.ask((s) => s.prepareTransaction(draft))
  ready.sign(by)
  return send(stellar, ready)
}

export async function deployLiar(by: Keypair) {
  const wasm = readFileSync(
    new URL('../../../contracts/liar/target/wasm32v1-none/release/liar.wasm', import.meta.url),
  )
  await act(by, Operation.uploadContractWasm({ wasm }))
  const made = await act(
    by,
    Operation.createCustomContract({ address: new Address(by.publicKey()), wasmHash: hash(wasm) }),
  )
  return made.value ? Address.fromScVal(made.value).toString() : ''
}
