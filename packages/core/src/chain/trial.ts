/**
 * Proves Stellar's own library works on this device: opens a throwaway testnet account, then builds, prepares, signs
 * and sends one contract call from it, and waits for Stellar to confirm. Testnet only. The account's key is never kept.
 */
import {
  Address,
  Asset,
  Keypair,
  nativeToScVal,
  Operation,
  rpc,
  TransactionBuilder,
} from '@stellar/stellar-sdk'
import { NETWORKS, TIME } from '../config/index.ts'

export interface Trial {
  hash: string
  /** Milliseconds from "send" to Stellar's yes. */
  ms: number
  link: string
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

export async function trialPayment(to: string): Promise<Trial> {
  const net = NETWORKS.testnet
  const key = Keypair.random()
  const funded = await fetch(`${net.friendbot}?addr=${key.publicKey()}`)
  if (!funded.ok) throw new Error(`Testnet gave no money (HTTP ${funded.status})`)

  const server = new rpc.Server(net.rpc[0] as string)
  const pay = Operation.invokeContractFunction({
    contract: Asset.native().contractId(net.passphrase),
    function: 'transfer',
    args: [
      new Address(key.publicKey()).toScVal(),
      new Address(to).toScVal(),
      nativeToScVal(1_000_000n, { type: 'i128' }),
    ],
  })
  const draft = new TransactionBuilder(await server.getAccount(key.publicKey()), {
    fee: '1000000',
    networkPassphrase: net.passphrase,
  })
    .addOperation(pay)
    .setTimeout(60)
    .build()
  const ready = await server.prepareTransaction(draft)
  ready.sign(key)

  const start = performance.now()
  const { hash, status } = await server.sendTransaction(ready)
  if (status === 'ERROR') throw new Error('Stellar refused it')
  for (let waited = 0; waited < 12 * TIME.block; waited += 500) {
    const seen = await server.getTransaction(hash)
    if (seen.status === 'SUCCESS')
      return { hash, ms: Math.round(performance.now() - start), link: `${net.explorer}/tx/${hash}` }
    if (seen.status === 'FAILED') throw new Error('Stellar failed it')
    await wait(500)
  }
  throw new Error('No answer from Stellar in a minute')
}
