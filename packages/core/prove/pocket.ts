/**
 * A long and a short on Lumens with real Testnet transactions: our pockets, Blend's own code, and the exchange people
 * really use there. Only the price is ours to say, because Blend's pool on Testnet always says the same one, and a stop
 * could never go off. Prints what each step cost, how long it took and how much of a transaction's room it used.
 * `pnpm prove:pocket`, after `stellar contract build` in `contracts/` and in `contracts/stage/`.
 */
import { readFileSync } from 'node:fs'
import {
  Account,
  hash,
  type Keypair,
  Operation,
  type rpc,
  TransactionBuilder,
  xdr,
} from '@stellar/stellar-sdk'
import {
  block,
  coinContract,
  connect,
  dryRun,
  guardCalls,
  marginTerms,
  newNumber,
  type PocketTrade,
  pocketAddress,
  pocketCalls,
  pocketsCalls,
  readAccount,
  send,
  type Tree,
} from '../src/chain/index.ts'
import { address, i128, list, read, struct, u32 } from '../src/chain/value.ts'
import { USDC } from '../src/config/index.ts'
import { make, wasm } from './deploy.ts'
import { device } from './device.ts'
import { house } from './house.ts'
import { fund, log, must, net, ONE, Payer, Person, XLM } from './kit.ts'

const stellar = connect(net)
const own = house(Number(process.env.PORT ?? 8827))
const DOLLAR = coinContract(USDC.testnet, net.passphrase)
/** The plain pool of dollars and Lumens on the exchange, 0.1%. */
const POOL = 'CCGFVAHVN4XGY2SKWNCLBMIJ6EPT3FELLMIBQMVTC2DNVX3HPBA23OMU'
const file = (at: string) => readFileSync(new URL(`../../../contracts/${at}`, import.meta.url))
const pause = (ms: number) => new Promise((d) => setTimeout(d, ms))
const money = (units: bigint, digits = 4) => (Number(units) / 1e7).toFixed(digits)

const [boss, runner] = await Promise.all([fund(), fund(), own.up()])
const [pays, runs, bank] = [new Payer(boss), new Payer(runner), new Payer(await fund())]
const asks = async <T>(call: Tree): Promise<T> =>
  read<T>((await dryRun(stellar, boss.publicKey(), call)).result?.retval as xdr.ScVal)
const has = (coin: string, who: string) => asks<bigint>(leaf(coin, 'balance', [address(who)]))
function leaf(contract: string, name: string, args: xdr.ScVal[]): Tree {
  return { contract, function: name, args, inside: [] }
}

/** What a transaction used of the 400 million instructions and 41.9 MB it may. */
async function used(id: string) {
  const t = await stellar.ask((s) => s.getTransaction(id))
  const says: Record<string, number> = {}
  const events = (t as { diagnosticEventsXdr?: xdr.DiagnosticEvent[] }).diagnosticEventsXdr ?? []
  for (const e of events) {
    const body = (e.event as unknown as { body: { v0: { topics: xdr.ScVal[]; data: xdr.ScVal } } }).body.v0
    const [kind, what] = body.topics.map((v) => String(read(v)))
    if (kind === 'core_metrics' && what) says[what] = Number(read(body.data))
  }
  return `${((says.cpu_insn ?? 0) / 1e6).toFixed(0)} million instructions, ${((says.mem_byte ?? 0) / 1e6).toFixed(1)} MB`
}

/** Something the paying account itself agrees to. */
const does = async (
  payer: Payer,
  operation: xdr.Operation,
  again = 3,
): Promise<Awaited<ReturnType<typeof send>>> => {
  const before = (await readAccount(stellar, payer.key.publicKey())).sequence
  try {
    return await once(payer, operation)
  } catch (e) {
    if ((e as { code?: string }).code !== 'ECONNABORTED' || !again) throw e
    // The server took too long to say it has it. Did it arrive?
    await pause(12_000)
    if ((await readAccount(stellar, payer.key.publicKey())).sequence === before)
      return does(payer, operation, again - 1)
    return { hash: 'arrived', fee: 0n } as unknown as Awaited<ReturnType<typeof send>>
  }
}
const once = (payer: Payer, operation: xdr.Operation) =>
  payer.make(async (sequence) => {
    const t = new TransactionBuilder(new Account(payer.key.publicKey(), String(sequence - 1n)), {
      ...{ fee: '10000000', networkPassphrase: net.passphrase },
    })
      .addOperation(operation)
      .setTimeout(120)
      .build()
    const ready = await stellar.ask((s: rpc.Server) => s.prepareTransaction(t))
    ready.sign(payer.key)
    return ready
  })
const calls = (payer: Payer, c: Tree) =>
  does(payer, Operation.invokeContractFunction({ contract: c.contract, function: c.function, args: c.args }))
async function puts(code: Buffer, args: xdr.ScVal[], name: string) {
  await does(pays, Operation.uploadContractWasm({ wasm: code }))
  const one = make(boss, net.passphrase, code, new TextEncoder().encode(name), args)
  const landed = await does(pays, one.create())
  log('P', `${name} is there`, `${one.at} ${landed.hash}`)
  return one.at
}

// The stage: prices, and Blend's pool with real Lumens and dollars in it.
const stage = await puts(
  file('stage/target/wasm32v1-none/release/stage.wasm'),
  [address(boss.publicKey())],
  'stage',
)
const lends = await puts(
  file('tests/theirs/blend.wasm'),
  [
    ...[address(boss.publicKey()), xdr.ScVal.scvString('Stage'), address(stage), u32(2_000_000), u32(6)],
    ...[i128(5n * ONE), address(stage), address(stage)],
  ],
  'blend',
)
const reserve = (index: number) => {
  const of = (a: number, b: number) => u32(index === 0 ? a : b)
  return struct({
    ...{ index: u32(index), decimals: u32(7), enabled: xdr.ScVal.scvBool(true) },
    ...{ c_factor: of(7_500_000, 9_500_000), l_factor: of(7_500_000, 9_500_000) },
    ...{ util: of(4_000_000, 8_000_000), max_util: of(7_000_000, 9_000_000) },
    ...{ r_base: of(100_000, 300_000), r_one: of(300_000, 400_000), r_two: of(3_000_000, 1_200_000) },
    ...{ r_three: u32(50_000_000), reactivity: of(50, 20), supply_cap: i128(10_000_000_000_000_000n) },
  })
}
const says = async (coin: string, price: bigint) => {
  await calls(pays, leaf(stage, 'says', [address(coin), i128(price)]))
}
/** What the exchange pays for a Lumen right now. */
async function fair() {
  const out = await asks<bigint>(
    leaf(POOL, 'estimate_swap', [
      u32(1),
      u32(0),
      xdr.ScVal.scvU128(new xdr.Uint128Parts({ hi: 0n, lo: 100n * ONE })),
    ]),
  )
  return (out * 1_001n) / 100_000n
}
for (const [index, coin] of [XLM, DOLLAR].entries()) {
  await calls(pays, leaf(lends, 'queue_set_reserve', [address(coin), reserve(index)]))
  await calls(pays, leaf(lends, 'set_reserve', [address(coin)]))
}
await calls(pays, leaf(lends, 'set_status', [u32(0)]))
await says(DOLLAR, ONE)
await says(XLM, await fair())

const ask = (coin: string, amount: bigint, type: number) =>
  struct({ address: address(coin), amount: i128(amount), request_type: u32(type) })
/** Free Lumens, and dollars for some of them on the exchange. */
async function rich(key: Keypair, dollars: bigint) {
  const more = await Promise.all([1, 2, 3].map(() => fund()))
  for (const one of more) {
    const { sequence } = await readAccount(stellar, one.publicKey())
    const t = new TransactionBuilder(new Account(one.publicKey(), String(sequence)), {
      ...{ fee: '10000', networkPassphrase: net.passphrase },
    })
      .addOperation(Operation.accountMerge({ destination: key.publicKey() }))
      .setTimeout(60)
      .build()
    t.sign(one)
    await send(stellar, t)
  }
  const payer = new Payer(key)
  const [code, issuer] = USDC.testnet.split(':') as [string, string]
  const { Asset } = await import('@stellar/stellar-sdk')
  const asset = new Asset(code, issuer)
  await payer.make(async (sequence) => {
    const t = new TransactionBuilder(new Account(key.publicKey(), String(sequence - 1n)), {
      ...{ fee: '10000', networkPassphrase: net.passphrase },
    })
      .addOperation(Operation.changeTrust({ asset }))
      .setTimeout(60)
      .build()
    t.sign(key)
    return t
  })
  const u128 = (n: bigint) => xdr.ScVal.scvU128(new xdr.Uint128Parts({ hi: 0n, lo: n }))
  await calls(
    payer,
    leaf(POOL, 'swap_strict_receive', [
      address(key.publicKey()),
      u32(1),
      u32(0),
      u128(dollars),
      u128(20_000n * ONE),
    ]),
  )
}
await rich(boss, 4_300n * ONE)
for (const [coin, much] of [
  [XLM, 14_000n * ONE],
  [DOLLAR, 3_900n * ONE],
] as const) {
  const who = address(boss.publicKey())
  await calls(pays, leaf(lends, 'submit', [who, who, who, list([ask(coin, much, 2)])]))
}
log('P', 'Blend has 14,000 Lumens and 3,900 dollars to lend')

// Our two contracts. Each one's address is in the other's terms, so the first is worked out before it's made.
const codes = { margin: wasm('margin'), pockets: wasm('pockets') }
await does(pays, Operation.uploadContractWasm({ wasm: codes.margin }))
const name = crypto.getRandomValues(new Uint8Array(16))
const pockets = make(boss, net.passphrase, codes.pockets, name, []).at
const terms = marginTerms({
  ...{
    pockets,
    lends,
    dollar: DOLLAR,
    lumens: XLM,
    pool: POOL,
    runner: runner.publicKey(),
    least: 10n * ONE,
  },
})
await does(pays, Operation.uploadContractWasm({ wasm: codes.pockets }))
const made = make(boss, net.passphrase, codes.pockets, name, [
  ...[list([xdr.ScVal.scvBytes(hash(codes.margin))]), list([terms]), list([address(POOL)])],
])
must('its address doesn’t depend on its terms', made.at === pockets)
log('P', 'pockets are there', `${pockets} ${(await does(pays, made.create())).hash}`)

// Somebody with a quantum-safe wallet and dollars.
const me = device(own.server, own.url)
await me.w.start()
await me.w.create('testnet')
await me.w.confirmKey()
const { owner = '', guard = '' } = me.w.get().wallet ?? {}
const ada = new Person(Uint8Array.from((await me.passkeys.read()).secret))
await me.w.change({ kind: 'coin', coin: USDC.testnet })
await calls(pays, leaf(DOLLAR, 'transfer', [address(boss.publicKey()), address(owner), i128(300n * ONE)]))
const at = pocketAddress({ pockets, owner, guard, passphrase: net.passphrase })
must(
  'the same address as the contract says',
  at === (await asks<string>(leaf(pockets, 'at', [address(owner), address(guard), u32(0), u32(0)]))),
)
const pocket = pocketCalls(at, guard)
log('P', 'a wallet with 300 dollars', `${owner} ${guard} pocket ${at}`)

const trade = () => asks<PocketTrade>(pocket.trade())
const held = () => asks<{ behind: bigint; owed: bigint }>(pocket.held())
const told: string[] = []
/** One approval by the quantum-safe key, and what it cost. */
async function presses(what: string, asked: Tree[], takes = 0n) {
  // The guard calls the pocket itself, so its key only has to agree to what the pocket fetches.
  const inside = asked.flatMap((c) => c.inside)
  const tree = guardCalls(guard).run(
    newNumber(await block(stellar)),
    takes > 0n ? [{ coin: DOLLAR, take: takes, least: 0n }] : [],
    asked,
    inside,
  )
  const t = Date.now()
  const landed = await bank.call(tree, [await ada.approve(guard, tree)])
  await tells(what, landed, Date.now() - t)
}
async function tells(what: string, landed: { hash: string; fee: bigint | string | number }, ms: number) {
  const line = `${what}: ${(ms / 1000).toFixed(1)} s, ${(Number(landed.fee) / 1e7).toFixed(4)} XLM, ${await used(landed.hash)}`
  told.push(`${line} ${landed.hash}`)
  log('P', line, landed.hash)
}
async function stop(what: string, by: Payer, key: Keypair, number: number) {
  const t = Date.now()
  const landed = await calls(by, pocketCalls(at, key.publicKey()).press(number))
  await tells(what, landed, Date.now() - t)
}
/** Nothing of a finished trade is left anywhere. */
async function gone(before: bigint, what: string) {
  const [now, mine] = [await trade(), await held()]
  must(`${what}: it’s over`, !now.open && mine.behind === 0n && mine.owed === 0n)
  must(`${what}: nothing lies there`, (await has(DOLLAR, at)) === 0n && (await has(XLM, at)) <= 100n)
  must(`${what}: nor at the pockets`, (await has(DOLLAR, pockets)) === 0n && (await has(XLM, pockets)) === 0n)
  log(
    'P',
    `${what}: ${money(before)} dollars before, ${money(await has(DOLLAR, owner))} after, ${money(now.back)} came home`,
  )
}

let first = true
for (const [long, times] of [
  [true, 1],
  [true, 2],
  [false, 1],
  [false, 2],
] as const) {
  const what = `${long ? 'long' : 'short'} ${times}×`
  await says(XLM, await fair())
  const before = await has(DOLLAR, owner)
  const amount = 40n * ONE
  const make = first ? [pocketsCalls(pockets).make(owner, guard)] : []
  await presses(
    `${what}, open with 40 dollars`,
    [...[...make, pocket.open({ long, times, amount, least: 1n, pool: POOL, dollar: DOLLAR })]],
    amount,
  )
  first = false
  let now = await trade()
  const { behind, owed } = await held()
  log(
    'P',
    `${what}: ${money(now.size, 2)} Lumens for ${money(now.worth, 2)} dollars, behind it ${money(behind, 2)}, owed ${money(owed, 2)}`,
  )
  const price = await fair()
  const away = (hundredths: bigint) => (price * (10_000n + (long ? -hundredths : hundredths))) / 10_000n
  // The exchange stays where it is, so a profit that's to be taken by itself can't be far from there.
  const aim = !long && times === 1 ? 40n : 500n
  await presses(`${what}, a stop 2% away and a profit ${Number(aim) / 100}%`, [
    pocket.set({
      number: now.number,
      version: now.version,
      stop: away(200n),
      profit: away(-aim),
      follow: 0,
    }),
  ])
  now = await trade()
  if (now.times === 2) {
    await presses(
      `${what}, 5 dollars more`,
      [pocket.add({ ...now, amount: 5n * ONE, dollar: DOLLAR })],
      5n * ONE,
    )
    now = await trade()
  }
  await presses(`${what}, a quarter closed`, [pocket.close({ ...now, part: 25, least: 1n, pool: POOL })])
  now = await trade()
  must('a quarter is gone', now.open && now.back > 0n)
  if (long && times === 1) {
    // Goes along with the price, and goes off when it turns.
    await presses(`${what}, the stop follows 1% behind`, [
      pocket.set({ number: now.number, version: now.version, stop: 0n, profit: 0n, follow: 100 }),
    ])
    await says(XLM, (price * 103n) / 100n)
    await stop(`${what}, the stop goes up`, runs, runner, now.number)
    must('it went up', (await trade()).stop > (price * 101n) / 100n)
    await says(XLM, (price * 1_015n) / 1_000n)
    // The exchange really pays 1.5% less than that. It takes 1% at once, and a little less at each new price.
    await stop(`${what}, it goes off, and the exchange pays too little`, runs, runner, now.number)
    must('it waits', (await trade()).going)
    await says(XLM, await fair())
    await stop(`${what}, at the next price it’s sold`, runs, runner, now.number)
  } else if (long) {
    // The price said falls by 2.5%. What the exchange pays doesn't, so it's sold for more than that.
    await says(XLM, away(250n))
    const early = await calls(bank, pocketCalls(at, bank.key.publicKey()).press(now.number)).then(
      () => false,
      () => true,
    )
    must('a stranger has to wait a minute', early)
    log('P', 'a stranger was refused in the first minute')
    await pause(66_000)
    const b = await has(DOLLAR, owner)
    // The room for strangers is one fee of a pool, so a small trade goes at once.
    await rich(bank.key, 1n * ONE)
    await stop(`${what}, the stop goes off by a stranger`, bank, bank.key, now.number)
    must('it came home', (await has(DOLLAR, owner)) > b)
  } else if (times === 1) {
    const [there, near] = [away(-aim), ((await fair()) * 9_950n) / 10_000n]
    await says(XLM, near < there ? near : there)
    await stop(`${what}, the profit is taken`, runs, runner, now.number)
  } else await presses(`${what}, all closed`, [pocket.close({ ...now, part: 100, least: 1n, pool: POOL })])
  await gone(before, what)
}

// Without the exchange: she brings what's owed, and gets the Lumens themselves.
{
  await says(XLM, await fair())
  const amount = 20n * ONE
  await presses(
    'long 2×, open with 20 dollars',
    [pocket.open({ long: true, times: 2, amount, least: 1n, pool: POOL, dollar: DOLLAR })],
    amount,
  )
  const now = await trade()
  const lumens = await has(XLM, owner)
  const brought = (await held()).owed + 1_000n
  await presses(
    'long 2×, closed without the exchange',
    // Nothing is sold, so in dollars she only gets back what wasn't needed.
    [pocket.close({ ...now, part: 100, least: -brought, brought: { coin: DOLLAR, amount: brought } })],
    brought,
  )
  must('the Lumens came home', (await has(XLM, owner)) - lumens > 100n * ONE)
  must('it’s over', !(await trade()).open)
}
console.log(`\n${told.join('\n')}`)
console.log(JSON.stringify({ stage, lends, pockets, pocket: at, owner, guard }))
process.exit(0)
