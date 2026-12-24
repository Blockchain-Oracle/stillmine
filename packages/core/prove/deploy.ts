/**
 * Puts the guard's code and a factory on a network, and prints what goes into `src/config`. Run after
 * `stellar contract build`. The factory's address depends only on the paying account and on both contracts, so
 * running twice changes nothing.
 *
 * Testnet: `DEPLOYER=S… node prove/deploy.ts`.
 * Mainnet costs real XLM, so a person does it, at a keyboard: `node prove/deploy.ts mainnet`. The first run makes an
 * address and says how much to send it. The next one shows the price and asks. `node prove/deploy.ts mainnet back G…`
 * sends home what's left.
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { Address, hash, Keypair, Operation, StrKey, TransactionBuilder, xdr } from '@stellar/stellar-sdk'
import { codeKey, connect, hex, type Stellar, send } from '../src/chain/index.ts'
import { FACTORY_CODE, GUARD_CODES, NETWORKS } from '../src/config/index.ts'

const wasm = (name: string) =>
  readFileSync(new URL(`../../../contracts/target/wasm32v1-none/release/${name}.wasm`, import.meta.url))
const NAMES = ['guard', 'factory'] as const
type Code = Record<(typeof NAMES)[number], Buffer>
/** Read once, so what was checked is what gets sent, whatever happens to the files meanwhile. */
const built = (): Code => ({ guard: wasm('guard'), factory: wasm('factory') })
/** Making the factory costs a small part of this. */
const MOST_CREATE = 1

function parts(key: Keypair, passphrase: string, code: Code) {
  const salt = hash(new Uint8Array([...hash(code.guard), ...hash(code.factory)]))
  const from = new Address(key.publicKey())
  const id = hash(
    xdr.HashIdPreimage.envelopeTypeContractId(
      new xdr.HashIdPreimageContractId({
        networkId: hash(new TextEncoder().encode(passphrase)),
        contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(
          new xdr.ContractIdPreimageFromAddress({ address: from.toScAddress(), salt }),
        ),
      }),
    ).toXdr(),
  )
  const create = Operation.createCustomContract({
    ...{ address: from, wasmHash: hash(code.factory), salt },
    constructorArgs: [xdr.ScVal.scvBytes(hash(code.guard))],
  })
  return {
    create,
    factory: Address.contract(id).toString(),
    guardCode: hex(hash(code.guard)),
    factoryCode: hex(hash(code.factory)),
  }
}

const draft = async (stellar: Stellar, key: Keypair, operation: xdr.Operation, fee = '100000') =>
  new TransactionBuilder(await stellar.ask((s) => s.getAccount(key.publicKey())), {
    ...{ fee, networkPassphrase: stellar.network.passphrase },
  })
    .addOperation(operation)
    .setTimeout(120)
    .build()

/** Which of the two contracts' code the network already has. */
async function there(stellar: Stellar, code: Code) {
  const has = async (name: (typeof NAMES)[number]) =>
    !!(await stellar.ask((s) => s.getLedgerEntries(codeKey(hex(hash(code[name])))))).entries.length
  return { guard: await has('guard'), factory: await has('factory') }
}

/** `most`: XLM each step may cost, when it's real money. */
export async function deploy(
  key: Keypair,
  stellar: Stellar = connect(NETWORKS.testnet),
  code = built(),
  most?: Record<string, number>,
) {
  const { create, factory, guardCode } = parts(key, stellar.network.passphrase, code)
  const operate = async (operation: xdr.Operation, what: string) => {
    const ready = await draft(stellar, key, operation).then((t) =>
      stellar.ask((s) => s.prepareTransaction(t)),
    )
    if (most && Number(ready.fee) / 1e7 > (most[what] ?? 0))
      throw new Error(
        `The ${what} costs ${Number(ready.fee) / 1e7} XLM now, more than you agreed to. Stopped`,
      )
    ready.sign(key)
    return send(stellar, ready)
  }
  const cost: Record<string, string> = {}
  const already = await there(stellar, code)
  for (const name of NAMES) {
    if (already[name]) continue
    const landed = await operate(Operation.uploadContractWasm({ wasm: code[name] }), name)
    cost[name] = `${Number(landed.fee) / 1e7} XLM`
  }
  const made = await operate(create, 'create').catch((e) => {
    if (/ExistingValue/.test(e.message ?? '')) return undefined
    throw e
  })
  if (made) cost.create = `${Number(made.fee) / 1e7} XLM`
  return { factory, guardCode, cost }
}

/** Real money. Nothing is sent without a person typing yes. */
async function mainnet(back?: string) {
  if (!process.stdin.isTTY) throw new Error('Mainnet needs a person at the keyboard')
  const terminal = createInterface({ input: process.stdin, output: process.stdout })
  const yes = async (question: string) => (await terminal.question(`${question} Type yes: `)).trim() === 'yes'
  try {
    const file = join(homedir(), '.stillmine/secrets/mainnet-deployer')
    if (!existsSync(file)) {
      mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
      writeFileSync(file, Keypair.random().secret(), { mode: 0o600, flag: 'wx' })
    }
    chmodSync(file, 0o600)
    const key = Keypair.fromSecret(readFileSync(file, 'utf8').trim())
    const stellar = connect(NETWORKS.mainnet)
    const code = built()
    const { guardCode, factoryCode } = parts(key, stellar.network.passphrase, code)
    if (!GUARD_CODES.includes(guardCode) || factoryCode !== FACTORY_CODE)
      throw new Error('These contracts aren’t the ones that were reviewed. Build them again')
    const horizon = await fetch(`${NETWORKS.mainnet.horizon}/accounts/${key.publicKey()}`)
    if (!horizon.ok && horizon.status !== 404) throw new Error('Couldn’t reach Stellar. Try again')
    const money = horizon.ok
      ? ((await horizon.json()) as { balances: { asset_type: string; balance: string }[] }).balances
      : []
    const has = Number(money.find((b) => b.asset_type === 'native')?.balance ?? 0)

    if (back) {
      if (!StrKey.isValidEd25519PublicKey(back)) throw new Error('That isn’t a G… address')
      if (!has) return console.log('There’s nothing left to send home.')
      console.log(`Sends all ${has} XLM to ${back}. Not an exchange: this carries no memo.`)
      if (!(await yes('Go on?'))) return console.log('Nothing was sent.')
      const t = await draft(stellar, key, Operation.accountMerge({ destination: back }))
      t.sign(key)
      return console.log('Sent:', `${NETWORKS.mainnet.explorer}/tx/${(await send(stellar, t)).hash}`)
    }

    if (!has) return console.log(`Send 40 XLM to ${key.publicKey()} from any wallet, then run this again.`)
    const already = await there(stellar, code)
    const most: Record<string, number> = { create: MOST_CREATE }
    for (const name of NAMES) {
      if (already[name]) continue
      const t = await draft(stellar, key, Operation.uploadContractWasm({ wasm: code[name] }))
      const ready = await stellar.ask((s) => s.prepareTransaction(t))
      // A little room, because the price moves with how busy Stellar is.
      most[name] = (Number(ready.fee) / 1e7) * 1.05
    }
    const price = Object.values(most).reduce((sum, x) => sum + x, 0)
    console.log(
      `It has ${has} XLM. Putting Stillmine on mainnet costs at most about ${price.toFixed(1)} XLM.`,
    )
    // An address keeps one XLM.
    if (has - 1 < price)
      return console.log(`Send ${Math.ceil(price + 2 - has)} XLM more to ${key.publicKey()}.`)
    if (!(await yes('Do it?'))) return console.log('Nothing was sent.')
    console.log(await deploy(key, stellar, code, most))
  } finally {
    terminal.close()
  }
}

if (import.meta.main) {
  const [on, what, to] = process.argv.slice(2)
  if (on === 'mainnet') await mainnet(what === 'back' ? (to ?? 'missing') : undefined)
  else {
    const secret = process.env.DEPLOYER
    if (!secret) throw new Error('Set DEPLOYER to the secret of a funded testnet account')
    console.log(await deploy(Keypair.fromSecret(secret)))
  }
}
