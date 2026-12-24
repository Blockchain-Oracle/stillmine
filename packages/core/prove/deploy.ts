/**
 * Puts the guard's code and a factory on testnet. Run after `stellar contract build`, with a funded account's secret
 * in DEPLOYER. The factory's address depends only on that account and on both contracts, so running twice changes
 * nothing. Prints what goes into `src/config`.
 */
import { readFileSync } from 'node:fs'
import { Address, hash, Keypair, Operation, TransactionBuilder, xdr } from '@stellar/stellar-sdk'
import { hex, send } from '../src/chain/index.ts'
import { net, stellar } from './kit.ts'

const wasm = (name: string) =>
  readFileSync(new URL(`../../../contracts/target/wasm32v1-none/release/${name}.wasm`, import.meta.url))

export async function deploy(key: Keypair) {
  const operate = async (operation: xdr.Operation) => {
    const account = await stellar.ask((s) => s.getAccount(key.publicKey()))
    const draft = new TransactionBuilder(account, { fee: '100000', networkPassphrase: net.passphrase })
      .addOperation(operation)
      .setTimeout(120)
      .build()
    const ready = await stellar.ask((s) => s.prepareTransaction(draft))
    ready.sign(key)
    return send(stellar, ready)
  }
  const code = { guard: wasm('guard'), factory: wasm('factory') }
  const cost: Record<string, string> = {}
  for (const name of ['guard', 'factory'] as const) {
    const landed = await operate(Operation.uploadContractWasm({ wasm: code[name] }))
    cost[name] = `${Number(landed.fee) / 1e7} XLM`
  }
  const salt = hash(new Uint8Array([...hash(code.guard), ...hash(code.factory)]))
  const made = await operate(
    Operation.createCustomContract({
      address: new Address(key.publicKey()),
      wasmHash: hash(code.factory),
      salt,
      constructorArgs: [xdr.ScVal.scvBytes(hash(code.guard))],
    }),
  ).catch((e) => {
    if (/ExistingValue/.test(e.message ?? '')) return undefined
    throw e
  })
  if (made) cost.create = `${Number(made.fee) / 1e7} XLM`
  const id = hash(
    xdr.HashIdPreimage.envelopeTypeContractId(
      new xdr.HashIdPreimageContractId({
        networkId: hash(new TextEncoder().encode(net.passphrase)),
        contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(
          new xdr.ContractIdPreimageFromAddress({
            address: new Address(key.publicKey()).toScAddress(),
            salt,
          }),
        ),
      }),
    ).toXdr(),
  )
  return { factory: Address.contract(id).toString(), guardCode: hex(hash(code.guard)), cost }
}

if (import.meta.main) {
  const secret = process.env.DEPLOYER
  if (!secret) throw new Error('Set DEPLOYER to the secret of a funded testnet account')
  console.log(await deploy(Keypair.fromSecret(secret)))
}
