/**
 * One address does on Mainnet what a person can do in the wallet, once each, through the live app's own server: an
 * ordinary key trades, goes off, and from then on the same address pays, sends by link, bets, lends, buys a coin, opens
 * for a site and changes devices. With enough XLM it also goes short with a loan and borrows. Every transaction is
 * written into `proof/mainnet.json`.
 *
 * It costs real XLM, so a person starts it, at a keyboard: `node prove/mainnet.ts`. The money comes from the wallet that
 * pays everybody's gas, and what's left goes back there. Its keys and every step are kept in `~/.stillmine/secrets`
 * before anything is sent, so when it stops, the same command carries on where it was.
 * The same with free coins, to try it first: `node prove/mainnet.ts testnet`.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { deserialize, serialize } from 'node:v8'
import {
  Account,
  Asset,
  Keypair,
  Operation,
  Transaction,
  TransactionBuilder,
  xdr,
} from '@stellar/stellar-sdk'
import {
  approval,
  carry,
  connect,
  dryRun,
  guardCalls,
  newNumber,
  readAccount,
  send,
  type Tree,
  withQuantumKey,
} from '../src/chain/index.ts'
import { address, read as fromStellar, i128, u32 } from '../src/chain/value.ts'
import { letters, openFor, pairingText, readPairing, visitKey } from '../src/change/index.ts'
import {
  BLOCKS,
  LEND,
  minuteIn,
  NETWORKS,
  type NetworkId,
  NOETHER,
  STAND_INS,
  SWAP,
  TRADE,
  USDC,
} from '../src/config/index.ts'
import { readPool } from '../src/earn/index.ts'
import type { Action, What } from '../src/flow/index.ts'
import { isRunning } from '../src/flow/index.ts'
import type { Passkeys } from '../src/keys/passkey.ts'
import { newWords } from '../src/keys/words.ts'
import { readLink, readTake } from '../src/people/links.ts'
import { toTake } from '../src/people/make-link.ts'
import { readHistory } from '../src/read/home.ts'
import { readAccount as holds } from '../src/read/index.ts'
import { closesAt, endsAt, nextRound, type Round, roundName, type Side } from '../src/rounds/index.ts'
import { ourServer } from '../src/server/index.ts'
import { follow, giveYes, lookAt } from '../src/sites/index.ts'
import { pocketOf } from '../src/trade/blend.ts'
import { readTrades, worthAt } from '../src/trade/index.ts'
import { pricesNow } from '../src/trade/price.ts'
import { leastBack, leastToOpen, worstOf, wouldOpen } from '../src/trade/sums.ts'
import { createWallet, type Kept } from '../src/wallet/index.ts'
import { log, must, Person } from './kit.ts'

const on: NetworkId = process.argv[2] === 'testnet' ? 'testnet' : 'mainnet'
const real = on === 'mainnet'
if (real && !process.stdin.isTTY) throw new Error('Mainnet needs a person at the keyboard')
const net = NETWORKS[on]
const stellar = connect(net)
const API = process.env.API ?? 'https://api.stillmine.xyz'
const server = ourServer(API)
const secrets = join(homedir(), '.stillmine/secrets')
const FILE = join(secrets, `life-${on}.bin`)

/** A wallet may act six times a minute on Mainnet. */
const APART = 11_000

// ── What it keeps ──────────────────────────────────────────────────────────────

interface Row {
  feature: string
  what: string
  by?: 'ordinary' | 'ml-dsa-65' | 'one-time' | 'someone'
  hash: string
  of?: string
  at?: string
  fee?: string
  /** All it took, oldest first, when that's more than one transaction. */
  steps?: string[]
}
interface Box {
  passkeys: Map<string, Uint8Array>
  kept?: Kept
  done: Map<string, Action>
}
interface Life {
  /** The ordinary key it begins with. It counts for nothing once it's off. */
  secret: string
  boxes: Record<'me' | 'friend' | 'laptop', Box>
  /** Steps that are over. */
  over: string[]
  /** The number of each payment, from before it was sent. */
  pays: Record<string, string>
  rows: Row[]
  round?: Round
  words?: string
}
const box = (): Box => ({ passkeys: new Map(), done: new Map() })
const life: Life = existsSync(FILE)
  ? deserialize(readFileSync(FILE))
  : {
      secret: Keypair.random().secret(),
      boxes: { me: box(), friend: box(), laptop: box() },
      ...{ over: [], pays: {}, rows: [] },
    }
function save() {
  mkdirSync(dirname(FILE), { recursive: true, mode: 0o700 })
  writeFileSync(`${FILE}.new`, serialize(life), { mode: 0o600 })
  renameSync(`${FILE}.new`, FILE)
}
save()

const pause = (ms: number) => new Promise((d) => setTimeout(d, ms))
const key = Keypair.fromSecret(life.secret)
const owner = key.publicKey()
const xlm = { id: 'native', code: 'XLM' }
const usd = { id: USDC[on], code: 'USDC' }
/** On Testnet the pool has a dollar of its own. */
const lends = { id: LEND[on].borrows, code: 'USDC' }
const euro = { id: real ? (LEND.mainnet.lends[1] ?? '') : STAND_INS[2], code: 'EURC' }
const asset = (id: string) =>
  id === 'native' ? Asset.native() : new Asset(...(id.split(':') as [string, string]))
const record = async <T>(at: string): Promise<T> => {
  const r = await fetch(`${net.horizon}${at}`)
  if (!r.ok) throw new Error(`Stellar’s record says ${r.status}`)
  return r.json() as Promise<T>
}
const units = (n: number) => `${BigInt(Math.round(n * 1e7))}`

async function until<T>(what: string, look: () => Promise<T | undefined | false>, seconds = 120): Promise<T> {
  const end = Date.now() + seconds * 1_000
  while (Date.now() < end) {
    const found = await look().catch(() => undefined)
    if (found) return found
    await pause(1_500)
  }
  throw new Error(`Never seen: ${what}`)
}
const priceOf = async (coin: 'XLM' | 'BTC') => (await until('a price', pricesNow, 30))[coin] ?? 0n
const xlmFor = async (dollars: number) => dollars / (Number(await priceOf('XLM')) / 1e7)
/** XLM it puts down for its loan. The pool makes none on less than $5, and it counts Lumens at three quarters. */
const DOWN = real ? Math.ceil(await xlmFor(5.2 / 0.75)) : 20
/** What its ordinary key swaps. */
const FIRST = 22
/** XLM for a trade of $10, together with what an address has to keep and a little for a price that moves. */
const TEN = Math.ceil((await xlmFor(10.05)) * 1.02)
/** XLM. What it starts with when there's enough for a short and a loan, what it starts with when there isn't, and what
 * stays with the wallet that pays everybody's gas. That wallet gets most of it back before it pays for a second wallet. */
const [ALL, FEW, STAYS] = real ? [TEN + 4, 45, 13] : [300, 45, 13]
/** What has to lie there for a trade of $10, and for a loan. */
const [TRADES, LOANS] = real ? [TEN + 7 - FIRST, DOWN + 7] : [160, 25]

/** Written down once Stellar has it. */
async function write(feature: string, what: string, by: Row['by'], hash = '', of?: string) {
  must(`${feature} has its transaction`, /^[0-9a-f]{64}$/.test(hash))
  if (life.rows.some((r) => r.hash === hash && r.what === what)) return
  const t = await until(`${feature} on Stellar’s record`, async () => {
    const r = await record<{ created_at: string; successful: boolean; fee_charged: string }>(
      `/transactions/${hash}`,
    )
    return r.successful && r
  })
  const fee = (Number(t.fee_charged) / 1e7).toString()
  life.rows.push({ feature, what, by, hash, at: t.created_at, fee, ...(of && { of }) })
  save()
  log('L', `${feature}: ${what}`, hash)
}
const isOver = (name: string) => life.over.includes(name)
/** Once, also when it's all started again. */
async function step(name: string, run: () => Promise<unknown>) {
  if (isOver(name)) return
  await run()
  life.over.push(name)
  save()
}

async function does(by: Keypair, operations: xdr.Operation[]) {
  const { sequence } = await readAccount(stellar, by.publicKey())
  const t = new TransactionBuilder(new Account(by.publicKey(), sequence.toString()), {
    ...{ fee: '10000', networkPassphrase: net.passphrase },
  }).setTimeout(60)
  for (const o of operations) t.addOperation(o)
  const ready = t.build()
  ready.sign(by)
  return send(stellar, ready)
}
const has = async (coin: string, who = owner) =>
  Number((await holds(net, who)).coins.find((c) => c.id === coin)?.amount ?? 0)

// ── Its devices ────────────────────────────────────────────────────────────────

function device(which: keyof Life['boxes']) {
  const b = life.boxes[which]
  const read = async (id = [...b.passkeys.keys()].at(-1)) => {
    const secret = b.passkeys.get(id ?? '')
    if (!id || !secret) throw new Error('No such passkey')
    return { id, secret: Uint8Array.from(secret) }
  }
  const passkeys: Passkeys = {
    available: async () => true,
    read,
    create: async (name) => {
      const id = `${name} ${b.passkeys.size}`
      b.passkeys.set(id, crypto.getRandomValues(new Uint8Array(32)))
      save()
      return read(id)
    },
  }
  const w = createWallet({
    keep: {
      read: async () => structuredClone(b.kept),
      write: async (k) => {
        b.kept = structuredClone(k)
        save()
      },
    },
    store: {
      all: async () => [...b.done.values()],
      save: async (a) => {
        b.done.set(a.id, a)
        save()
      },
    },
    ...{ passkeys, server, base: API },
  })
  return { w, passkeys }
}
type Device = ReturnType<typeof device>
const awake = async ({ w }: Device) => {
  if (w.get().phase === 'locked') await w.unlock()
  w.used()
}

const last = new Map<Device, number>()
/** One payment, or whatever else a wallet does. Started again, it's looked up by its number and not paid a second time. */
async function did(name: string, what: () => Promise<What> | What, by: Device) {
  await awake(by)
  const { w } = by
  const now = () => w.get().actions.find((a) => a.id === life.pays[name])
  if (!now()) {
    await pause(Math.max(0, (last.get(by) ?? 0) + APART - Date.now()))
    last.set(by, Date.now())
    const p = await w.prepare(await what())
    life.pays[name] = Buffer.from(p.number.random).toString('hex')
    save()
    must('its number is what we wrote down', (await w.pay(p)) === life.pays[name])
  }
  while (isRunning(now() as Action)) await pause(200)
  const a = now() as Action
  if (a.state !== 'done' || !a.end?.hash) {
    delete life.pays[name]
    save()
    throw new Error(`${name}: ${a.state}, ${JSON.stringify(a.no ?? a.end)}`)
  }
  // What's read next has to be newer than this.
  await pause(4_000)
  return { hash: a.end.hash, a, id: a.id }
}

/** The transactions in which a guard let a key in or took one out, newest last. */
async function said(guard: string, from: number) {
  const { events } = await stellar.ask((s) =>
    s.getEvents({ startLedger: from, filters: [{ type: 'contract', contractIds: [guard] }], limit: 100 }),
  )
  return events.map((e) => e.txHash)
}
const block = () => stellar.ask((s) => s.getLatestLedger()).then((l) => l.sequence)
/** What the address itself did since then, oldest first, with its first step. */
async function since(from: number, who = owner) {
  type Did = { _embedded: { records: { type: string; transaction_hash: string; created_at: string }[] } }
  const { _embedded } = await record<Did>(`/accounts/${who}/operations?order=desc&limit=60`)
  return _embedded.records.filter((r) => Date.parse(r.created_at) >= from - 6_000).reverse()
}
/** A change of the wallet itself. */
async function changed(what: string, by: Device, run: () => Promise<unknown>) {
  await awake(by)
  const at = Date.now()
  await run()
  must(`${what} (${JSON.stringify(by.w.get().change?.stopped ?? '')})`, !by.w.get().change?.stopped)
  await by.w.seen().catch(() => {})
  return at
}
/** One that lets a key in or takes one out. The hash is the guard's own yes, which it writes on Stellar. */
async function changes(what: string, by: Device, guard: string, run: () => Promise<unknown>) {
  const from = await block()
  const at = await changed(what, by, run)
  const yes = await until(`${what}: the yes`, async () => (await said(guard, from)).at(-1))
  await pause(6_000)
  return { yes, at }
}

// ── The money ──────────────────────────────────────────────────────────────────

const terminal = real ? createInterface({ input: process.stdin, output: process.stdout }) : undefined
const agreed = async (question: string) =>
  !terminal || (await terminal.question(`${question} Type yes: `)).trim() === 'yes'
/** Pays everybody's gas. On Testnet somebody new with free coins stands in for it. */
async function bank() {
  if (real) return Keypair.fromSecret(readFileSync(join(secrets, 'mainnet-deployer'), 'utf8').trim())
  const some = Keypair.random()
  await until('free coins', async () => (await fetch(`${net.friendbot}?addr=${some.publicKey()}`)).ok)
  return some
}
const pays = await bank()

if (!isOver('the end')) {
  const [there, here] = await Promise.all([has('native', pays.publicKey()), has('native').catch(() => 0)])
  const enough = (n: number) => there - (n - here) >= STAYS
  const begun = isOver('start')
  // Started again, it only asks for more when what's missing can't be done with what's there.
  const away =
    (life.pays.borrow && !isOver('loan')) || (life.pays['dollars for it'] && !isOver('trade closed'))
  const lacks = !away && ((!isOver('trade closed') && here <= TRADES) || (!isOver('loan') && here <= LOANS))
  const more = begun ? lacks : true
  const goal = !more ? 0 : enough(ALL) ? ALL : begun ? 0 : FEW
  const gives = Math.ceil(goal - here)
  if (goal && gives > 0) {
    console.log(`The wallet that pays the gas has ${there.toFixed(1)} XLM.`)
    if (!enough(goal)) {
      console.log(
        `Send ${Math.ceil(STAYS + gives - there)} XLM more to ${pays.publicKey()}, then run this again.`,
      )
      process.exit(0)
    }
    if (goal !== ALL)
      console.log(
        `A trade with leverage and a loan need more, because the smallest are $10 and $5. For those, answer no and send ` +
          `${Math.ceil(STAYS + ALL - here - there)} XLM to ${pays.publicKey()} first. Or answer yes, and all the rest is done now.`,
      )
    console.log(`${gives} XLM go to ${owner}, a new address of its own, which does everything once.`)
    console.log(
      goal === ALL
        ? 'Most of it comes back after a few minutes, and what’s left at the end.'
        : 'What’s left stays there for the next run.',
    )
    if (!(await agreed('Do it?'))) {
      console.log('Nothing was sent.')
      process.exit(0)
    }
    const to = { destination: owner }
    const opened = await does(pays, [
      here
        ? Operation.payment({ ...to, asset: Asset.native(), amount: `${gives}` })
        : Operation.createAccount({ ...to, startingBalance: `${gives}` }),
    ])
    if (here) await write('Get paid', `${gives} XLM, at the address it always had`, 'someone', opened.hash)
    await pause(5_000)
  }
  if (!begun) life.over.push('start')
  save()
}

// ── An ordinary address, with an ordinary key ──────────────────────────────────

await step('ordinary', async () => {
  const gives = FIRST
  const what = `Its ordinary key adds USDC and swaps ${gives} XLM for it`
  const before = (await since(0)).find((o) => o.type.startsWith('path_payment'))?.transaction_hash
  if (before) return write('Before', what, 'ordinary', before)
  const [best] = (
    await record<{ _embedded: { records: { destination_amount: string }[] } }>(
      `/paths/strict-send?source_asset_type=native&source_amount=${gives}&destination_assets=${usd.id}`,
    )
  )._embedded.records
  // On Testnet that exchange has silly prices, so there it takes whatever comes.
  const least = real ? (Number(best?.destination_amount ?? 0) * 0.99).toFixed(7) : '0.0000001'
  must(`a fair price for ${gives} XLM (${least} USDC)`, !real || Number(least) > gives * 0.05)
  const { hash } = await does(key, [
    Operation.changeTrust({ asset: asset(usd.id) }),
    Operation.pathPaymentStrictSend({
      ...{ sendAsset: Asset.native(), sendAmount: `${gives}`, destination: owner },
      ...{ destAsset: asset(usd.id), destMin: least },
    }),
  ])
  await write('Before', what, 'ordinary', hash)
})

// ── The switch ─────────────────────────────────────────────────────────────────

const me = device('me')
await me.w.start()
await step('switch', async () => {
  const from = Date.now()
  if (!me.w.get().wallet && me.w.get().phase !== 'stopped' && me.w.get().phase !== 'making') {
    await me.w.bring(on, { secret: life.secret })
    must('it’s ready to switch', (await me.w.look(owner)).owner === owner)
    me.w.agree(owner, { dollars: true, leave: [] })
    await me.w.create(on)
    await me.w.confirmKey()
  }
  for (let i = 0; i < 4 && me.w.get().phase === 'stopped'; i++) await me.w.carryOn()
  must(`the old key is off ${JSON.stringify(me.w.get().stopped ?? '')}`, me.w.get().wallet?.owner === owner)
  type Off = { _embedded: { records: { transaction_hash: string; master_key_weight?: number }[] } }
  const off = await until('the old key went off', async () => {
    const { _embedded } = await record<Off>(`/accounts/${owner}/operations?order=desc&limit=100`)
    return _embedded.records.find((o) => o.master_key_weight === 0)?.transaction_hash
  })
  const what = 'The ordinary key sets its own weight to 0. The address stays the same'
  await write('The switch', what, 'ordinary', off)
  log('L', `switched in ${((Date.now() - from) / 1_000).toFixed(0)} s`)
})
const guard = me.w.get().wallet?.guard ?? ''
must('it has a guard', !!guard)
await step('turned down', async () => {
  const no = await does(key, [
    Operation.payment({ destination: pays.publicKey(), asset: Asset.native(), amount: '1' }),
  ]).then(
    () => 'it went',
    (e) => String((e as Error).message).match(/tx_\w+/)?.[0] ?? String(e),
  )
  must(`Stellar turns the ordinary key down (${no})`, no === 'tx_bad_auth')
  log('L', `the ordinary key tries to pay: ${no}`)
})

const swap = (coin: typeof xlm, into: typeof xlm, amount: string) =>
  ({
    ...{ kind: 'swap', coin, into, amount, moves: SWAP.usual },
    ...{ gets: '0', least: '0', route: '' },
  }) as What
/** Room for a coin it never had. */
async function room(coin: string, name: string) {
  const issuer = coin.split(':')[1]
  if (!(await holds(net, owner)).coins.some((c) => c.id === coin))
    await changed('room for a coin', me, () => me.w.change({ kind: 'coin', coin }))
  type Did = { _embedded: { records: { type: string; asset_issuer?: string; transaction_hash: string }[] } }
  const trust = await until('room for it on Stellar’s record', async () => {
    const { _embedded } = await record<Did>(`/accounts/${owner}/operations?order=desc&limit=200`)
    return _embedded.records.find((o) => o.type === 'change_trust' && o.asset_issuer === issuer)
      ?.transaction_hash
  })
  await write('Add a coin', `Room for ${name}, while the ordinary key stays off`, 'one-time', trust)
}

// ── What needs the most, first ─────────────────────────────────────────────────

const left: string[] = []
/** One that needs more than there may be. Whatever stops it, the rest goes on. */
async function maybe(name: string, run: () => Promise<unknown>) {
  await step(name, run).catch((e) => {
    left.push(`${name}: ${String((e as Error).message ?? e)}`)
    log('!', `${name} didn’t happen: ${String((e as Error).message ?? e)}`)
  })
}
// ── Ten times, with a dollar of its own ────────────────────────────────────────

/**
 * Zenex, a market for Lumens on Stellar with other people's money in its pot. It takes a trade from one dollar. An order
 * goes in, and somebody of theirs fills it at the next price, a few seconds later. What it pays lands on the guard.
 */
const ZENEX = real
  ? { market: 'CCFAGINF6GMNNPIHXDIUM6KOSDMTKIU5J67O5Y75MGOJAYVOVHYUP5ZB', coin: usd.id }
  : {
      market: 'CDNT4MLYK7FDJJIPMAWZQZ2IM2OOTSP7UVCO6WFLX6MMSXC3MGEWT5F4',
      coin: 'USDC:GCLSQU55UGBZQITOD4JFGEMIFAAUZSHZ6V2BK7BQNZ2F76V5KNXLOUGC',
    }
const theirs = asset(ZENEX.coin).contractId(net.passphrase)
const leaf = (contract: string, name: string, args: xdr.ScVal[]): Tree => ({
  ...{ contract, function: name, args, inside: [] },
})
const LONG = xdr.ScVal.scvBool(true)
const [ORDERS, CLOSES] = [0, 3]
const FILLS = 100_000n
const asks = async <T>(tree: Tree) =>
  fromStellar<T>((await dryRun(stellar, pays.publicKey(), tree)).result?.retval ?? xdr.ScVal.scvVoid())
const open10 = async () =>
  asks<{ notional: bigint }>(leaf(ZENEX.market, 'get_position', [address(guard), LONG])).then(
    (p) => p.notional > 0n,
    () => false,
  )
/** Sent by whoever pays the gas. The guard takes it only with the quantum-safe key's yes, whoever sends it. */
const sends = async (tree: Tree, signed: xdr.SorobanAuthorizationEntry[] = []) => {
  const { sequence } = await readAccount(stellar, pays.publicKey())
  return send(stellar, await carry(stellar, pays, sequence + 1n, tree, signed))
}
async function orders(kind: number, size: bigint, puts: bigint) {
  const now = await block()
  const takes = puts + FILLS
  const order = [address(guard), LONG, u32(kind), i128(size), i128(puts), i128(0n), i128(0n), u32(now + 60)]
  const tree = guardCalls(guard).run(
    newNumber(now),
    [{ coin: theirs, take: takes, least: 0n }],
    [leaf(ZENEX.market, 'create_order', order)],
    [leaf(theirs, 'transfer', [address(guard), address(ZENEX.market), i128(takes)])],
  )
  const secret = [...life.boxes.me.passkeys.values()].at(-1)
  if (!secret) throw new Error('No passkey')
  const yes = withQuantumKey(
    approval(guard, tree, now + BLOCKS.approval),
    new Person(Uint8Array.from(secret)),
    net.passphrase,
  )
  return sends(tree, [yes])
}
/** The transaction in which theirs filled it. */
const fill = (name: string, from: number) =>
  until(
    `Zenex’s ${name}`,
    async () => {
      const { events } = await stellar.ask((s) =>
        s.getEvents({
          ...{ startLedger: from, limit: 1_000 },
          filters: [{ type: 'contract', contractIds: [ZENEX.market] }],
        }),
      )
      const its = events.find((e) => {
        const [what, who] = e.topic.slice(0, 2).map((t) => fromStellar<unknown>(t))
        return what === name && who === guard
      })
      if (!its) return
      const v = fromStellar<{ price: bigint; returned?: bigint }>(its.value)
      return { hash: its.txHash, price: Number(v.price) / 1e18, back: Number(v.returned ?? 0n) / 1e7 }
    },
    90,
  )
/** Marked before it's sent. A second one goes out only once the first one's yes has run out. */
const waits = () => Date.now() - Number(life.pays['ten times'] ?? 0) < 180_000
if (!isOver('ten times')) {
  await maybe('ten times', async () => {
    if (!real && !(await has(ZENEX.coin))) {
      await room(ZENEX.coin, 'Zenex’s own USDC')
      await fetch('https://api-testnet.zenex.trade/v1/tx/faucet/claim', {
        ...{ method: 'POST', headers: { 'content-type': 'application/json' } },
        body: JSON.stringify({ account: owner, token: theirs }),
      })
      await until('their free dollars', async () => (await has(ZENEX.coin)) > 1.1, 40)
    }
    if (!(await open10()) && !life.pays['ten times closing']) {
      if (waits()) throw new Error('One is still on its way. Run this again in three minutes')
      must('a dollar of its own', (await has(ZENEX.coin)) >= 1.02)
      const from = await block()
      life.pays['ten times'] = `${Date.now()}`
      save()
      const { hash } = await orders(ORDERS, 100_000_000n, 10_000_000n)
      const what = '$10 of Lumens with $1 of its own, ten times long at Zenex'
      await write('Long or short', what, 'ml-dsa-65', hash)
      const filled = await fill('open_fill', from)
      await write('Long or short', `Zenex fills it at $${filled.price.toFixed(4)}`, 'someone', filled.hash)
    }
    let from = Number(life.pays['ten times closing'] ?? 0)
    // Told to close before, and it's gone: then it did. Otherwise it's told, or told again once that yes has run out.
    if (!from || (await open10())) {
      await until('it’s open', open10, 60)
      // Theirs keeps a new one shut for half a minute.
      await pause(from ? 0 : 35_000)
      if (from && (await block()) - from < 40)
        throw new Error('It’s closing. Run this again in three minutes')
      from = await block()
      life.pays['ten times closing'] = `${from}`
      save()
      const { hash } = await orders(CLOSES, 2n ** 127n - 1n, 0n)
      await write('Long or short', 'Closed again, all of it', 'ml-dsa-65', hash)
    }
    const closed = await fill('close_fill', from)
    const what = `Zenex pays $${closed.back.toFixed(2)} of the dollar back, at $${closed.price.toFixed(4)}`
    await write('Long or short', what, 'someone', closed.hash)
  })
  await maybe('ten times home', async () => {
    if (!isOver('ten times')) throw new Error('Not closed yet')
    const lies = () => asks<bigint>(leaf(theirs, 'balance', [address(guard)]))
    if (await lies()) await sends(guardCalls(guard).home(theirs))
    must('nothing is left on the guard', (await lies()) === 0n)
  })
}

// ── Lend and borrow ────────────────────────────────────────────────────────────

if (lends.id !== usd.id)
  await maybe('the pool’s own dollar', async () => {
    await room(lends.id, 'Blend’s own USDC')
    await did('the pool’s own dollar', () => swap(xlm, lends, units(10)), me)
  })
await maybe('lend', async () => {
  const lent = await did(
    'lend',
    () => ({ kind: 'earn', does: 'lend', coin: lends, amount: units(0.5) }) as What,
    me,
  )
  await write('Lend', '0.5 USDC into Blend v2.1', 'ml-dsa-65', lent.hash)
  const all = async () =>
    ({ kind: 'earn', does: 'take-out', coin: lends, amount: units(0.5), all: true }) as What
  const out = await did('take out', all, me)
  await write('Lend', 'All of it back out', 'ml-dsa-65', out.hash)
})
if ((await has('native')) > DOWN + 6 || life.pays.borrow)
  await maybe('loan', async () => {
    const down = { coin: xlm, amount: units(DOWN) }
    const takes = { kind: 'earn', does: 'borrow', coin: lends, amount: units(real ? 1 : 0.5), down } as What
    const loan = await did('borrow', () => takes, me)
    const what = `${real ? 1 : 0.5} USDC, with ${DOWN} XLM put down in the same approval`
    await write('Borrow', what, 'ml-dsa-65', loan.hash)
    const owes = async () => {
      const owed = (await readPool(net, guard)).mine?.owed[lends.id] ?? 0n
      return {
        kind: 'earn',
        does: 'pay-back',
        coin: lends,
        all: true,
        amount: `${owed + owed / 100n}`,
      } as What
    }
    const back = await did('pay back', owes, me)
    await write('Borrow', 'All of it paid back', 'ml-dsa-65', back.hash)
    const home = await did(
      'take back',
      () => ({ kind: 'earn', does: 'take-back', coin: xlm, amount: '0', all: true }) as What,
      me,
    )
    await write('Borrow', 'And the XLM taken back', 'ml-dsa-65', home.hash)
  })
else left.push('loan: needs more XLM')

// ── Long or short ──────────────────────────────────────────────────────────────

/** The smallest there is. On Mainnet twice short on Lumens with a loan from Blend, on Testnet ten times long at Noether. */
const goes = real
  ? ({ kind: 'trade', by: 'blend', on: 'XLM', long: false, times: 2 } as const)
  : ({ kind: 'trade', by: 'noether', on: 'BTC', long: true, times: 10 } as const)
const PUTS = real ? 10 : 11
/** What it comes back in. Noether has a dollar of its own on Testnet. */
const margin = { id: real ? usd.id : (NOETHER.testnet?.coin ?? ''), code: 'USDC' }
const trades = () => readTrades(net, { guard, ...(real && { pocket: pocketOf(net, { owner, guard }) }) })

/** About $8 of it, and what an address has to keep. Its first swap already brought two dollars. */
if (
  !isOver('trade closed') &&
  (life.pays['dollars for it'] || life.pays.trade || (await has('native')) > TRADES)
) {
  await maybe('dollars for it', async () => {
    const lacks = PUTS + (real ? 0.05 : 1.5) - (await has(usd.id))
    if (lacks <= 0) return
    const gives = Math.ceil((lacks / (Number(await priceOf('XLM')) / 1e7)) * 1.02)
    const { hash } = await did('dollars for it', () => swap(xlm, usd, units(gives)), me)
    await write('Swap', `${gives} XLM for USDC on Aquarius, or everything back`, 'ml-dsa-65', hash)
  })
  await maybe('trade', async () => {
    if (margin.id !== usd.id) await room(margin.id, 'Noether’s own USDC')
    const { made } = await trades()
    const opens = async () => {
      const [at, puts] = [await priceOf(goes.on), BigInt(units(PUTS))]
      const says = { ...goes, does: 'open', coin: usd, puts: `${puts}`, price: `${at}` }
      if (goes.by === 'noether')
        return {
          ...{ ...says, amount: units(PUTS + 1), worst: `${worstOf(at, goes.long)}` },
          way: { route: '', costs: '0', moves: SWAP.usual },
        } as What
      return {
        ...{ ...says, amount: `${puts}`, worst: `${worstOf(at, goes.long, TRADE.moves)}` },
        least: `${leastToOpen(wouldOpen({ ...goes, put: puts }, at), TRADE.moves)}`,
        ...(!made && { first: true }),
      } as What
    }
    const { hash } = await did('trade', opens, me)
    const what = real
      ? `$${PUTS * goes.times} short on Lumens with $${PUTS}, two times, with a loan from Blend`
      : `$${PUTS * goes.times} of Bitcoin with ${PUTS} USDC, ten times long at Noether`
    await write('Long or short', what, 'ml-dsa-65', hash)
  })
  await maybe('trade closed', async () => {
    const its = async () => (await trades()).open.find((x) => x.on === goes.on && x.by === goes.by)
    const o = await until('it’s open', its, 60)
    const closes = async () => {
      const at = await priceOf(goes.on)
      return {
        ...{ ...goes, does: 'close', id: o.id, version: o.version, coin: margin, part: 100 },
        ...{ amount: `${worthAt(o, at)}`, price: `${at}`, worst: `${worstOf(at, !goes.long)}` },
        least: `${leastBack(o, at, 100)}`,
      } as What
    }
    const { hash } = await did('trade closed', closes, me)
    await write('Long or short', 'Closed again, and what it was worth is back', 'ml-dsa-65', hash)
  })
  await maybe('swap back', async () => {
    // What's still to be paid, bet, lent and spent below stays.
    const ahead = { pay: 1.05, bets: 1, lend: 0.5, 'buy a coin': 0.4 }
    const stays = Object.entries(ahead).reduce((all, [name, puts]) => all + (isOver(name) ? 0 : puts), 0.2)
    const gives = Math.floor(((await has(usd.id)) - stays) * 100) / 100
    if (gives < 0.5) return
    const { hash } = await did('swap back', () => swap(usd, xlm, units(gives)), me)
    await write('Swap', `${gives} USDC back into XLM`, 'ml-dsa-65', hash)
  })
} else if (!isOver('dollars for it'))
  await maybe('swap', async () => {
    const { hash } = await did('swap', () => swap(xlm, usd, units(5)), me)
    await write('Swap', '5 XLM for USDC on Aquarius, or everything back', 'ml-dsa-65', hash)
  })

/** XLM that everything after this needs. The rest pays for other people's wallets again. */
const KEEPS = 28
if (isOver('trade closed') && isOver('loan'))
  await maybe('most of it back', async () => {
    const goes = Math.floor(((await has('native')) - KEEPS) * 10) / 10
    if (goes < 1) return
    const back = () => ({ kind: 'send', to: pays.publicKey(), coin: xlm, amount: units(goes) }) as What
    const { hash } = await did('most of it back', back, me)
    await write('Pay', `${goes} XLM go back to where they came from`, 'ml-dsa-65', hash)
  })

// ── A new wallet, a payment and a link ─────────────────────────────────────────

const friend = device('friend')
await friend.w.start()
await step('new wallet', async () => {
  if (!friend.w.get().wallet && friend.w.get().phase !== 'stopped') {
    await friend.w.create(on)
    await friend.w.confirmKey()
  }
  for (let i = 0; i < 4 && friend.w.get().phase === 'stopped'; i++) await friend.w.carryOn()
  const hers = friend.w.get().wallet?.owner ?? ''
  must(`a second wallet ${JSON.stringify(friend.w.get().stopped ?? '')}`, !!hers)
  type Off = { _embedded: { records: { transaction_hash: string; master_key_weight?: number }[] } }
  const off = await until('her key went off', async () => {
    const { _embedded } = await record<Off>(`/accounts/${hers}/operations?order=desc&limit=100`)
    return _embedded.records.find((o) => o.master_key_weight === 0)?.transaction_hash
  })
  const what = 'A new wallet from one passkey. The transaction that finishes it switches its ordinary key off'
  await write('Make my wallet', what, 'ordinary', off, hers)
})
const hers = friend.w.get().wallet?.owner ?? ''
await step('pay', async () => {
  const { hash } = await did('pay', () => ({ kind: 'send', to: hers, coin: usd, amount: units(1.05) }), me)
  await write('Pay', 'The same address pays 1.05 USDC with its new key', 'ml-dsa-65', hash)
})
await step('link', async () => {
  const link = minuteIn(7, Date.now())
  const { hash, id } = await did(
    'link',
    () => ({ kind: 'send', coin: xlm, amount: units(1), to: '', link }),
    me,
  )
  const what = '1 XLM set aside for whoever has the link, back home in 7 days if nobody comes'
  await write('Send with a link', what, 'ml-dsa-65', hash)
  const linkKey = me.w.linkKey(id)
  if (!linkKey) throw new Error('No key')
  const read = readLink(toTake('https://example.com', { network: on, key: linkKey }))
  const opened = read?.kind === 'take' ? readTake(read.text) : undefined
  if (!opened) throw new Error('Not a link')
  await awake(friend)
  const held = await until('what’s behind the link', () => friend.w.behind(opened))
  const from = Date.now()
  await friend.w.take(opened, held)
  const came = await until('it arrived', async () => {
    const all = await since(from, hers)
    return all.findLast((o) => /payment|account_merge|claim|invoke/.test(o.type))?.transaction_hash
  })
  await write('Send with a link', 'The new wallet takes it', 'someone', came, hers)
})

// ── Up or Down: two wallets on two sides, so one of them wins ──────────────────

const seconds = () => Date.now() / 1_000
await step('bets', async () => {
  if (!life.round || closesAt(life.round) - seconds() < 5) {
    // Alone in a round that's over: that's paid back by itself, and it all begins again in the next one.
    delete life.pays.up
    delete life.pays.down
    let round = nextRound('BTC', 5, seconds())
    if (closesAt(round) - seconds() < 75) {
      // Stellar's own clock is the last block's, and that's up to six seconds old.
      await pause((closesAt(round) - seconds() + 9) * 1_000)
      round = nextRound('BTC', 5, seconds())
    }
    life.round = round
    save()
  }
  const round = life.round
  const side = (s: Side): What => ({
    kind: 'bet',
    round,
    side: s,
    puts: units(1),
    coin: usd,
    amount: units(1),
  })
  const [up, down] = await Promise.all([
    did('up', () => side('up'), me),
    did('down', () => side('down'), friend),
  ])
  const says = '1 USDC on Bitcoin being higher when the five-minute round ends'
  await write('Up or Down', says, 'ml-dsa-65', up.hash)
  await write('Up or Down', 'The other wallet puts 1 USDC on lower', 'ml-dsa-65', down.hash, hers)
  log('L', `${roundName(round)} ends in ${Math.round(endsAt(round) - seconds())} s`)
})

// ── A coin it never had ────────────────────────────────────────────────────────

await maybe('buy a coin', async () => {
  await room(euro.id, 'EURC')
  const dollars = (await has(usd.id)) >= 0.4
  const buys = dollars ? swap(usd, euro, units(0.4)) : swap(xlm, euro, units(4))
  const { hash } = await did('buy a coin', () => buys, me)
  await write('Buy a coin', `EURC for ${dollars ? '0.4 USDC' : '4 XLM'}`, 'ml-dsa-65', hash)
})

// ── The round ──────────────────────────────────────────────────────────────────

await maybe('round paid', async () => {
  const round = life.round
  if (!round) throw new Error('No round')
  await pause(Math.max(0, endsAt(round) - seconds()) * 1_000)
  const won = await until(
    'the round is paid out',
    async () => {
      for (const who of [owner, hers]) {
        const row = (await readHistory(net, who)).rows.find(
          (r) => r.kind === 'paid-out' && r.round?.name === roundName(round),
        )
        if (row) return { who, hash: row.hash }
      }
    },
    420,
  )
  const first = won.who === owner
  const what = `${first ? 'Bitcoin was higher, so this address' : 'Bitcoin was lower, so the other wallet'} gets paid. Nobody had to ask`
  await write('Up or Down', what, 'someone', won.hash, first ? undefined : hers)
})

// ── Another site ───────────────────────────────────────────────────────────────

await maybe('site', async () => {
  const { secret } = await me.passkeys.read()
  const keys = new Person(Uint8Array.from(secret))
  const wallet = { network: on, owner, guard } as const
  const from = Date.now()
  await openFor({ stellar, server, keys, wallet, step: () => {} })
  await pause(6_000)
  const opening = (await since(from)).at(-1)?.transaction_hash
  const opens = 'The address opens for one visit, and lets in a key made for it'
  await write('Other Stellar sites', opens, 'one-time', opening)
  const visiting = await visitKey({ stellar, server, keys, wallet })
  if (!visiting) throw new Error('No key for the visit')
  const { sequence } = await readAccount(stellar, owner)
  const asked = new TransactionBuilder(new Account(owner, sequence.toString()), {
    ...{ fee: '10000', networkPassphrase: net.passphrase },
  })
    .addOperation(Operation.payment({ destination: hers, asset: Asset.native(), amount: '0.5' }))
    .setTimeout(120)
    .build()
  const paper = await lookAt(stellar, asked.toXdr(), { owner, guard })
  const given = await giveYes(stellar, paper, owner, visiting)
  await stellar.ask((s) => s.sendTransaction(new Transaction(given.envelope, net.passphrase)))
  must('the site’s payment landed', (await follow(stellar, owner, given)) === 'landed')
  const paid = 'A payment that a site asks for, signed with that key'
  await write('Other Stellar sites', paid, 'one-time', given.hash)
  log('L', 'the address closes by itself in ten minutes')
  await until(
    'it closed by itself',
    async () => !(await readAccount(stellar, owner)).signers.some((s) => s.kind === 'key' && s.weight > 0),
    780,
  )
  await pause(6_000)
  const closing = (await since(from))
    .filter((o) => o.transaction_hash !== given.hash)
    .at(-1)?.transaction_hash
  const closes = 'The address closes again. This was signed before it opened'
  await write('Other Stellar sites', closes, 'one-time', closing)
})

// ── Safety ─────────────────────────────────────────────────────────────────────

await maybe('backup words', async () => {
  life.words ??= newWords()
  save()
  const words = life.words
  const { yes } = await changes('backup words', me, guard, () => me.w.saveWords(words))
  await write('Backup words', '24 words become a second key of their own', 'ml-dsa-65', yes)
})
const laptop = device('laptop')
await laptop.w.start()
await maybe('another device', async () => {
  const { yes } = await changes('another device', me, guard, async () => {
    const link = readPairing(pairingText(await me.w.invite('Phone')))
    if (!link) throw new Error('Not a link')
    let seen = ''
    const never = new AbortController().signal
    const own = await laptop.w.makeKey(owner)
    const show = async (l: string) => {
      seen = l
    }
    const joining = laptop.w.join(link, own, show, never, 'Laptop')
    const code = await me.w.code(link, never)
    if (!code) throw new Error('No code')
    must(
      'both show the same letters',
      (await until('its letters', async () => seen)) === letters(link.guard, code),
    )
    await me.w.letIn(code)
    await joining
  })
  await write(
    'Another device',
    'A laptop joins with its own key, by a link that works once',
    'ml-dsa-65',
    yes,
  )
  const { hash } = await did(
    'laptop pays',
    () => ({ kind: 'send', to: hers, coin: xlm, amount: units(0.5) }),
    laptop,
  )
  await write('Another device', 'The laptop pays, with its own key', 'ml-dsa-65', hash)
})
await maybe('shut out', async () => {
  const gone = laptop.w.get().wallet?.key ?? ''
  must('there’s a laptop', !!gone)
  const keep = (await me.w.health()).keys.filter((k) => k !== gone)
  const { yes } = await changes('shut out', me, guard, () =>
    me.w.change({ kind: 'remove', keys: [gone], keep }),
  )
  await write('Shut out a device', 'The laptop is lost, so its key goes', 'ml-dsa-65', yes)
})

// ── The end ────────────────────────────────────────────────────────────────────

const missing = ['ten times', 'trade', 'trade closed', 'loan'].filter((s) => !isOver(s))
if (!missing.length && !left.length)
  await maybe('the end', async () => {
    const a = await record<{ subentry_count: number; num_sponsoring: number; num_sponsored: number }>(
      `/accounts/${owner}`,
    )
    const keeps = (2 + a.subentry_count + a.num_sponsoring - a.num_sponsored) * 0.5 + 2
    const goes = Math.floor(((await has('native')) - keeps) * 10) / 10
    if (goes < 1) return
    const { hash } = await did(
      'home',
      () => ({ kind: 'send', to: pays.publicKey(), coin: xlm, amount: units(goes) }),
      me,
    )
    await write('Pay', `${goes} XLM that are left go back to where they came from`, 'ml-dsa-65', hash)
  })

/** A change takes several transactions. Which ones is on Stellar's record: what the address did, and its guard's own yeses. */
const TAKES = [
  'The switch',
  'Add a coin',
  'Other Stellar sites',
  'Backup words',
  'Another device',
  'Shut out a device',
]
async function withSteps() {
  type Did = { _embedded: { records: { hash: string; ledger: number; successful: boolean }[] } }
  const { _embedded } = await record<Did>(`/accounts/${owner}/transactions?order=asc&limit=200`)
  const from = _embedded.records[0]?.ledger ?? (await block())
  const { events } = await stellar.ask((s) =>
    s.getEvents({ startLedger: from, filters: [{ type: 'contract', contractIds: [guard] }], limit: 200 }),
  )
  const when = new Map(_embedded.records.filter((t) => t.successful).map((t) => [t.hash, t.ledger]))
  for (const e of events) when.set(e.txHash, e.ledger)
  const all = [...when].sort(([, a], [, b]) => a - b).map(([hash]) => hash)
  const mains = new Set(life.rows.map((r) => r.hash))
  return life.rows.map((r) => {
    if (r.of || !TAKES.includes(r.feature)) return r
    const own = all.indexOf(r.hash)
    let [first, last] = [own, own]
    while (first > 0 && !mains.has(all[first - 1] ?? '')) first--
    while (last < all.length - 1 && !mains.has(all[last + 1] ?? '')) last++
    const steps = own < 0 ? [] : all.slice(first, last + 1)
    return steps.length > 1 ? { ...r, steps } : r
  })
}
{
  const at = real
    ? join(import.meta.dirname, '../../../proof/mainnet.json')
    : join(secrets, 'life-testnet.json')
  const all = existsSync(at) ? (JSON.parse(readFileSync(at, 'utf8')) as { rows: Row[] }) : { rows: [] }
  const others = all.rows.filter((r) => !life.rows.some((x) => x.hash === r.hash))
  const { factory, horizon, rpc } = net
  const says = {
    ...{ network: on, horizon, rpc: rpc[0], factory, ...all, address: owner, guard },
    ...{
      other: { address: hers, guard: friend.w.get().wallet?.guard },
      rows: [...others, ...(await withSteps())],
    },
  }
  writeFileSync(at, `${JSON.stringify(says, null, 2)}\n`)
}
log('L', `${life.rows.length} transactions by ${owner}`)
if (left.length || missing.length)
  console.log(
    `Not done yet: ${[...new Set([...left, ...missing])].join('. ')}.\nRun the same command again to carry on.`,
  )
else console.log('Done. Tell Claude: done')
process.exit(0)
