/**
 * Puts the guard's code, a factory, the rounds of Up or Down and the pockets for a long or short on Lumens on a network,
 * and prints what goes into `src/config`.
 * Run after `stellar contract build`. Each address depends only on the paying account, on the code and on what it's made
 * with, so running twice changes nothing.
 *
 * Testnet: `DEPLOYER=S… node prove/deploy.ts`. Pockets only come with `SELL=C…`, a plain pool of Lumens and dollars.
 * What Mainnet would cost, without a key and without sending anything: `node prove/deploy.ts price`.
 * Mainnet costs real XLM, so a person does it, at a keyboard: `node prove/deploy.ts mainnet`. The first run makes an
 * address and says how much to send it. The next one shows the price and asks. `node prove/deploy.ts mainnet back G…`
 * sends home what's left.
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import {
  Account,
  Address,
  hash,
  Keypair,
  Operation,
  StrKey,
  TransactionBuilder,
  xdr,
} from '@stellar/stellar-sdk'
import { codeKey, coinContract, connect, hex, marginTerms, type Stellar, send } from '../src/chain/index.ts'
import { address, list } from '../src/chain/value.ts'
import {
  FACTORY_CODE,
  GUARD_CODES,
  LEND,
  MARGIN_CODE,
  NETWORKS,
  type Network,
  ORACLE,
  POCKETS_CODE,
  POCKETS_SELL,
  ROUND,
  ROUNDS_CODE,
  TRADE,
  USDC,
} from '../src/config/index.ts'
import { roundTerms } from '../src/rounds/index.ts'

export const wasm = (name: string) =>
  readFileSync(new URL(`../../../contracts/target/wasm32v1-none/release/${name}.wasm`, import.meta.url))
const NAMES = ['guard', 'factory', 'rounds', 'margin', 'pockets'] as const
type Code = Record<(typeof NAMES)[number], Buffer>
/** Read once, so what was checked is what gets sent, whatever happens to the files meanwhile. */
const built = () => Object.fromEntries(NAMES.map((name) => [name, wasm(name)])) as Code
/** Making a contract out of its code costs a small part of this. */
const MOST_CREATE = 1
/** XLM. What the account that ends rounds and pays them out starts with on Mainnet, where nobody gives any away. */
const HOUSE_STARTS = 10

/** A contract that's made out of its code, and the address it always gets. */
export function make(key: Keypair, passphrase: string, code: Buffer, salted: Uint8Array, args: xdr.ScVal[]) {
  const from = new Address(key.publicKey())
  const salt = hash(salted)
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
  const how = { address: from, wasmHash: hash(code), salt, constructorArgs: args }
  return { at: Address.contract(id).toString(), create: () => Operation.createCustomContract(how) }
}

/**
 * Makes everybody's long or short on Lumens. What it sells in, who lends and which of our accounts presses a stop is
 * part of its address, so with other terms it's another one. Its own address is in those terms, and doesn't need them.
 */
function pocketsWith(key: Keypair, { id, passphrase }: Network, code: Code, pool: string) {
  const { pool: lends, coins, borrows } = LEND[id]
  const [dollar, lumens] = [coins[borrows], coins.native]
  if (!dollar || !lumens) throw new Error('Blend’s pool there has no dollars or no Lumens')
  const terms = { lends, dollar, lumens, pool, runner: ROUND.house, least: TRADE.least }
  const its = new TextEncoder().encode(
    [hex(hash(code.margin)), hex(hash(code.pockets)), ...Object.values(terms).map(String)].join(' '),
  )
  const { at } = make(key, passphrase, code.pockets, its, [])
  return make(key, passphrase, code.pockets, its, [
    list([xdr.ScVal.scvBytes(hash(code.margin))]),
    list([marginTerms({ pockets: at, ...terms })]),
    list([address(pool)]),
  ])
}

function parts(key: Keypair, network: Network, code: Code, sell = POCKETS_SELL[network.id]) {
  const { passphrase, id } = network
  const both = new Uint8Array([...hash(code.guard), ...hash(code.factory)])
  const terms = roundTerms({
    ...{ oracle: ORACLE[id], coin: coinContract(USDC[id], passphrase) },
    ...{ house: ROUND.house, most: ROUND.most[id] },
  })
  const its = new Uint8Array([...hash(code.rounds), ...terms.toXdr()])
  return {
    factory: make(key, passphrase, code.factory, both, [xdr.ScVal.scvBytes(hash(code.guard))]),
    rounds: make(key, passphrase, code.rounds, its, [terms]),
    pockets: sell ? pocketsWith(key, network, code, sell) : undefined,
    ...{ guardCode: hex(hash(code.guard)), factoryCode: hex(hash(code.factory)) },
    ...{ roundsCode: hex(hash(code.rounds)), marginCode: hex(hash(code.margin)) },
    pocketsCode: hex(hash(code.pockets)),
  }
}

const draft = async (stellar: Stellar, key: Keypair, operation: xdr.Operation, fee = '100000') =>
  new TransactionBuilder(await stellar.ask((s) => s.getAccount(key.publicKey())), {
    ...{ fee, networkPassphrase: stellar.network.passphrase },
  })
    .addOperation(operation)
    .setTimeout(120)
    .build()

/** Which contracts' code the network already has. */
async function there(stellar: Stellar, code: Code) {
  const { entries } = await stellar.ask((s) =>
    s.getLedgerEntries(...NAMES.map((name) => codeKey(hex(hash(code[name]))))),
  )
  const has = entries.map((e) => e.key.toXdr('base64'))
  return Object.fromEntries(
    NAMES.map((name) => [name, has.includes(codeKey(hex(hash(code[name]))).toXdr('base64'))]),
  ) as Record<(typeof NAMES)[number], boolean>
}

/** `most`: XLM each step may cost, when it's Mainnet. */
export async function deploy(
  key: Keypair,
  stellar: Stellar = connect(NETWORKS.testnet),
  code = built(),
  most?: Record<string, number>,
  sell?: string,
) {
  const { factory, rounds, pockets, guardCode, roundsCode } = parts(key, stellar.network, code, sell)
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
    if (already[name] || (!pockets && (name === 'margin' || name === 'pockets'))) continue
    const landed = await operate(Operation.uploadContractWasm({ wasm: code[name] }), name)
    cost[name] = `${Number(landed.fee) / 1e7} XLM`
  }
  for (const [name, one] of [
    ['the factory', factory] as const,
    ['the rounds', rounds] as const,
    ...(pockets ? [['the pockets', pockets] as const] : []),
  ]) {
    const made = await operate(one.create(), name).catch((e) => {
      if (/ExistingValue/.test(e.message ?? '')) return undefined
      throw e
    })
    if (made) cost[name] = `${Number(made.fee) / 1e7} XLM`
  }
  return { factory: factory.at, guardCode, rounds: rounds.at, roundsCode, pockets: pockets?.at, cost }
}

/** Ends rounds and pays them out. Our server has its key, and lets it hold dollars by itself. */
const hasHouse = (stellar: Stellar) =>
  stellar
    .ask((s) => s.getAccount(ROUND.house))
    .then(
      () => true,
      (e) => {
        if (/not found/i.test(String(e?.message ?? e))) return false
        throw e
      },
    )
async function openHouse(key: Keypair, stellar: Stellar) {
  const t = await draft(
    stellar,
    key,
    Operation.createAccount({ destination: ROUND.house, startingBalance: `${HOUSE_STARTS}` }),
  )
  t.sign(key)
  return (await send(stellar, t)).hash
}

const MADE = ['the factory', 'the rounds', 'the pockets']
/** Only what was reviewed goes on Mainnet. */
function reviewed(p: ReturnType<typeof parts>) {
  if (
    !GUARD_CODES.includes(p.guardCode) ||
    p.factoryCode !== FACTORY_CODE ||
    p.roundsCode !== ROUNDS_CODE ||
    p.marginCode !== MARGIN_CODE ||
    p.pocketsCode !== POCKETS_CODE
  )
    throw new Error('These contracts aren’t the ones that were reviewed. Build them again')
}

/** What it would cost on Mainnet now. Needs no key and sends nothing. */
async function price() {
  const [stellar, code] = [connect(NETWORKS.mainnet), built()]
  reviewed(parts(Keypair.random(), stellar.network, code))
  const already = await there(stellar, code)
  let all = 0
  for (const name of NAMES) {
    const t = new TransactionBuilder(new Account(ROUND.house, '0'), {
      ...{ fee: '100000', networkPassphrase: stellar.network.passphrase },
    })
      .addOperation(Operation.uploadContractWasm({ wasm: code[name] }))
      .setTimeout(120)
      .build()
    const costs = Number((await stellar.ask((s) => s.prepareTransaction(t))).fee) / 1e7
    if (!already[name]) all += costs
    console.log(`${name.padEnd(8)} ${costs.toFixed(2)} XLM${already[name] ? ', and it’s there already' : ''}`)
  }
  console.log(
    `${all.toFixed(2)} XLM in all, and at most ${MOST_CREATE} for each of the ${MADE.length} contracts.`,
  )
}

/** Mainnet. Nothing is sent without a person typing yes. */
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
    const its = parts(key, stellar.network, code)
    reviewed(its)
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

    if (!has) return console.log(`Send 225 XLM to ${key.publicKey()} from any wallet, then run this again.`)
    const [already, housed] = [await there(stellar, code), await hasHouse(stellar)]
    const most: Record<string, number> = Object.fromEntries(MADE.map((name) => [name, MOST_CREATE]))
    for (const name of NAMES) {
      if (already[name]) continue
      const t = await draft(stellar, key, Operation.uploadContractWasm({ wasm: code[name] }))
      const ready = await stellar.ask((s) => s.prepareTransaction(t))
      // A little room, because the price moves with how busy Stellar is.
      most[name] = (Number(ready.fee) / 1e7) * 1.05
    }
    const starts = housed ? 0 : HOUSE_STARTS
    const price = Object.values(most).reduce((sum, x) => sum + x, starts)
    console.log(
      `It has ${has} XLM. Putting Stillmine on mainnet costs at most about ${price.toFixed(1)} XLM.`,
    )
    if (starts) console.log(`${starts} of it goes to ${ROUND.house}, our own account that pays rounds out.`)
    // An address keeps one XLM.
    if (has - 1 < price)
      return console.log(`Send ${Math.ceil(price + 2 - has)} XLM more to ${key.publicKey()}.`)
    console.log('They get these addresses:')
    for (const [name, one] of Object.entries({
      factory: its.factory,
      rounds: its.rounds,
      pockets: its.pockets,
    }))
      console.log(`  ${name.padEnd(8)} ${one?.at}`)
    if (!(await yes('Do it?'))) return console.log('Nothing was sent.')
    console.log(await deploy(key, stellar, code, most))
    if (starts) console.log('The account for rounds:', await openHouse(key, stellar))
  } finally {
    terminal.close()
  }
}

if (import.meta.main) {
  const [on, what, to] = process.argv.slice(2)
  if (on === 'mainnet') await mainnet(what === 'back' ? (to ?? 'missing') : undefined)
  else if (on === 'price') await price()
  else {
    const secret = process.env.DEPLOYER
    if (!secret) throw new Error('Set DEPLOYER to the secret of a funded testnet account')
    const testnet = connect(NETWORKS.testnet)
    console.log(await deploy(Keypair.fromSecret(secret), testnet, built(), undefined, process.env.SELL))
  }
}
