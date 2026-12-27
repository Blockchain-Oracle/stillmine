/**
 * Somebody pays an address, on the test network: `node prove/tip.ts <address> [amount]`. For watching money arrive.
 * Always the same somebody within a day, kept in the folder for temporary files.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Asset, BASE_FEE, Horizon, Keypair, Operation, TransactionBuilder } from '@stellar/stellar-sdk'
import { fund, net } from './kit.ts'

const [to = '', amount = '25'] = process.argv.slice(2)
const kept = join(tmpdir(), 'stillmine-tip')
const known = existsSync(kept) && Date.now() - Number(readFileSync(kept, 'utf8').split(' ')[1]) < 86_400_000
const key = known ? Keypair.fromSecret(readFileSync(kept, 'utf8').split(' ')[0] as string) : await fund()
if (!known) writeFileSync(kept, `${key.secret()} ${Date.now()}`, { mode: 0o600 })
const horizon = new Horizon.Server(net.horizon)
const tx = new TransactionBuilder(await horizon.loadAccount(key.publicKey()), {
  ...{ fee: `${Number(BASE_FEE) * 10}`, networkPassphrase: net.passphrase },
})
  .addOperation(Operation.payment({ destination: to, asset: Asset.native(), amount }))
  .setTimeout(60)
  .build()
tx.sign(key)
const { hash } = await horizon.submitTransaction(tx)
console.log(`${amount} XLM from ${key.publicKey().slice(0, 4)}…${key.publicKey().slice(-4)}: ${hash}`)
