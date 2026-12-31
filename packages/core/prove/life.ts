/**
 * One address's whole life on Testnet, with everything a person can do in the wallet done once, one after another: it's
 * an ordinary address first, with an ordinary key that trades. Then that key goes off, and the same address pays, swaps,
 * lends, borrows, buys Bitcoin, bets on a round, goes long, sends by link and to another network, opens for a site and
 * changes devices. Every transaction is written down in `proof/testnet.json`, and `node proof/check.mjs` asks Stellar about each of them again.
 * `pnpm prove:life`, about a quarter of an hour. It needs `cast` for the way home from Arc, and leaves that out without
 * it. A round is paid out by whoever has our runner's key, so `pnpm dev:api` has to run beside it, or stillmine.xyz.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  Account,
  Address,
  Asset,
  type Keypair,
  Operation,
  Transaction,
  TransactionBuilder,
  type xdr,
} from '@stellar/stellar-sdk'
import { addressIn, bringHere, type OtherWallet } from '../src/across/bring.ts'
import { feeTo, wayIn } from '../src/across/circle.ts'
import { coinContract, readAccount, send } from '../src/chain/index.ts'
import { address, i128, list, struct, u32 } from '../src/chain/value.ts'
import { letters, openFor, pairingText, readPairing, visitKey } from '../src/change/index.ts'
import { LEND, minuteOf, NOETHER, ROUNDS, STAND_INS, STONES, SWAP, USDC } from '../src/config/index.ts'
import { placeAt } from '../src/config/others.ts'
import { readPool } from '../src/earn/index.ts'
import type { Action, Item, What } from '../src/flow/index.ts'
import { isRunning } from '../src/flow/index.ts'
import { newWords } from '../src/keys/words.ts'
import { readLink, readTake } from '../src/people/links.ts'
import { toTake } from '../src/people/make-link.ts'
import { readHistory } from '../src/read/home.ts'
import { readAccount as holds } from '../src/read/index.ts'
import { closesAt, endsAt, nextRound, roundName, type Side } from '../src/rounds/index.ts'
import { follow, giveYes, lookAt } from '../src/sites/index.ts'
import { readTrades, worthAt } from '../src/trade/index.ts'
import { pricesNow } from '../src/trade/price.ts'
import { leastBack, worstOf } from '../src/trade/sums.ts'
import { device } from './device.ts'
import { house } from './house.ts'
import { fund, log, must, net, ONE, Person, stellar } from './kit.ts'

/** Whose yes it was. `one-time`: a key that a way in brought, which only the wallet's quantum-safe keys can read. */
type By = 'ordinary' | 'ml-dsa-65' | 'one-time' | 'someone'
interface Row {
  feature: string
  what: string
  by: By
  hash: string
  /** The address it's about, when it isn't the one this is the life of. */
  of?: string
  /** All it took, oldest first, when that's more than one transaction. */
  steps?: string[]
  /** Its record on the other network. */
  there?: string
  at?: string
}
const rows: Row[] = []
const refused: { feature: string; what: string; said: string }[] = []
const begun = Date.now()

const own = house(Number(process.env.PORT ?? 8841), { STAYS: '45000' })
const pause = (ms: number) => new Promise((d) => setTimeout(d, ms))
const xlm = { id: 'native', code: 'XLM' }
const usd = { id: USDC.testnet, code: 'USDC' }
/** The pool has a test dollar of its own. */
const theirs = { id: LEND.testnet.borrows, code: 'USDC' }
const asset = (id: string) =>
  id === 'native' ? Asset.native() : new Asset(...(id.split(':') as [string, string]))
const record = <T>(at: string) => fetch(`${net.horizon}${at}`).then((r) => r.json() as Promise<T>)

function write(feature: string, what: string, by: By, hash = '', more: Partial<Row> = {}) {
  must(`${feature} has its transaction`, /^[0-9a-f]{64}$/.test(hash))
  rows.push({ feature, what, by, hash, ...more })
  log('L', `${feature}: ${what}`, hash)
}
async function until<T>(what: string, look: () => Promise<T | undefined | false>, seconds = 90): Promise<T> {
  for (let i = 0; i < seconds; i++) {
    const found = await look().catch(() => undefined)
    if (found) return found
    await pause(1_000)
  }
  throw new Error(`Never seen: ${what}`)
}

async function does(key: Keypair, operations: xdr.Operation[], contract = false) {
  const { sequence } = await readAccount(stellar, key.publicKey())
  const t = new TransactionBuilder(new Account(key.publicKey(), sequence.toString()), {
    ...{ fee: '1000000', networkPassphrase: net.passphrase },
  }).setTimeout(60)
  for (const o of operations) t.addOperation(o)
  const ready = contract ? await stellar.ask((s) => s.prepareTransaction(t.build())) : t.build()
  ready.sign(key)
  return send(stellar, ready)
}

/** Every transaction the address itself made since the last time this was asked, oldest first. */
let cursor = ''
async function since(of: string) {
  const { _embedded } = await record<{ _embedded: { records: { hash: string; paging_token: string }[] } }>(
    `/accounts/${of}/transactions?order=asc&limit=100${cursor && `&cursor=${cursor}`}`,
  )
  const { records } = _embedded
  cursor = records.at(-1)?.paging_token ?? cursor
  return records.map((r) => r.hash)
}

// ── An ordinary address, with an ordinary key ────────────────────────────────────────────────────────────────────

const [key, lender, ada, exchange, maker] = (await Promise.all([
  ...Array.from({ length: 5 }, () => fund()),
  own.up(),
] as const as Promise<Keypair>[])) as [Keypair, Keypair, Keypair, Keypair, Keypair]
const owner = key.publicKey()
await Promise.all([
  does(ada, [Operation.changeTrust({ asset: asset(usd.id) })]),
  does(exchange, [Operation.manageData({ name: 'config.memo_required', value: '1' })]),
])
{
  const { hash } = await does(key, [
    Operation.changeTrust({ asset: asset(usd.id) }),
    Operation.changeTrust({ asset: asset(theirs.id) }),
    Operation.pathPaymentStrictReceive({
      ...{ sendAsset: Asset.native(), sendMax: '4000', destination: owner },
      ...{ destAsset: asset(usd.id), destAmount: '150' },
    }),
    Operation.manageSellOffer({
      ...{ selling: Asset.native(), buying: asset(usd.id), amount: '100', price: '9', offerId: '0' },
    }),
  ])
  write(
    'Before',
    'Its ordinary key adds USDC, swaps for 150 of them and leaves an offer open',
    'ordinary',
    hash,
  )
}
{
  const { pool, borrows } = LEND.testnet
  const ask = (coin: string, units: bigint, request: number) =>
    struct({
      address: address(coinContract(coin, net.passphrase)),
      ...{ amount: i128(units), request_type: u32(request) },
    })
  const by = address(lender.publicKey())
  const args = [by, by, address(owner), list([ask('native', 1_000n * ONE, 2), ask(borrows, 100n * ONE, 4)])]
  await does(lender, [Operation.invokeContractFunction({ contract: pool, function: 'submit', args })], true)
}
await pause(5_000)
await since(owner)

// ── The switch ───────────────────────────────────────────────────────────────────────────────────────────────────

const me = device(own.server, own.url)
await me.w.start()
await me.w.bring('testnet', { secret: key.secret() })
must('it’s ready to switch', (await me.w.look(owner)).owner === owner)
me.w.agree(owner, { dollars: true, leave: [] })
await me.w.create('testnet')
await me.w.confirmKey()
for (let i = 0; i < 3 && me.w.get().phase === 'stopped'; i++) await me.w.carryOn()
must(`the old key is off ${JSON.stringify(me.w.get().stopped ?? '')}`, me.w.get().wallet?.owner === owner)
const guard = me.w.get().wallet?.guard ?? ''
await pause(5_000)
{
  const steps = await since(owner)
  type Did = { _embedded: { records: { type: string; master_key_weight?: number; offer_id?: string }[] } }
  let off = ''
  const before: string[] = []
  for (const hash of steps) {
    const { _embedded } = await record<Did>(`/transactions/${hash}/operations?limit=100`)
    if (_embedded.records.some((o) => o.master_key_weight === 0)) off = hash
    else before.push(hash)
  }
  write(
    'The switch',
    'The ordinary key sets its own weight to 0. The address stays the same',
    'ordinary',
    off,
    {
      steps: [...before, ...own.sent(guard, 0), off],
    },
  )
}
{
  const said = await does(key, [
    Operation.payment({ destination: ada.publicKey(), asset: Asset.native(), amount: '1' }),
  ]).then(
    () => 'it went',
    (e) => String((e as Error).message).match(/tx_\w+/)?.[0] ?? String(e),
  )
  // Any other error would only say that something went wrong here.
  must(`Stellar turns the ordinary key down (${said})`, said === 'tx_bad_auth')
  refused.push({ feature: 'The switch', what: 'The ordinary key tries to pay afterwards', said })
  log('L', `the ordinary key tries to pay: ${said}`)
}

// ── Every day ────────────────────────────────────────────────────────────────────────────────────────────────────

const now = (id: string, w = me.w) => w.get().actions.find((a) => a.id === id) as Action
async function did(what: What, w = me.w) {
  const id = await w.pay(await w.prepare(what))
  while (isRunning(now(id, w))) await pause(50)
  const a = now(id, w)
  must(`it happened (${JSON.stringify(a.no)})`, a.state === 'done' && !!a.end?.hash)
  // What's read next has to be newer than this.
  await pause(4_000)
  return { hash: a.end?.hash ?? '', a, id }
}
const units = (n: number) => `${BigInt(n) * ONE}`
const has = async (coin: string) =>
  BigInt(Math.round(Number((await holds(net, owner)).coins.find((c) => c.id === coin)?.amount ?? 0) * 1e7))

{
  const { hash } = await did({ kind: 'send', to: ada.publicKey(), coin: usd, amount: units(20) })
  write('Pay', 'The same address pays 20 USDC with its new key', 'ml-dsa-65', hash)
}
{
  const memo = { kind: 'text', value: 'ACCOUNT 4417' } as const
  const { hash, a } = await did({
    ...{ kind: 'send', to: exchange.publicKey(), coin: xlm, amount: units(5), memo },
  })
  const set = '5 XLM for the exchange go to a one-time address, with 1.1 XLM that it borrows'
  write('Pay an exchange', set, 'ml-dsa-65', a.mid?.hash)
  const there = 'They reach the exchange with its memo, and the 1.1 XLM come home'
  write('Pay an exchange', there, 'someone', hash)
}
{
  const { hash } = await does(ada, [
    Operation.pathPaymentStrictReceive({
      ...{ sendAsset: Asset.native(), sendMax: '1000', destination: owner },
      ...{ destAsset: asset(usd.id), destAmount: '35' },
    }),
  ])
  write('Get paid', 'Somebody pays it 35 USDC, at the address they always had', 'someone', hash)
}

// ── A new wallet, and money by link ──────────────────────────────────────────────────────────────────────────────

const friend = device(own.server, own.url)
await friend.w.start()
await friend.w.create('testnet')
await friend.w.confirmKey()
const { owner: hers = '', guard: herGuard = '' } = friend.w.get().wallet ?? {}
must('a second wallet', !!hers)
{
  type Did = {
    _embedded: { records: { type: string; transaction_hash: string; master_key_weight?: number }[] }
  }
  const off = await until('her key went off', async () => {
    const { _embedded } = await record<Did>(`/accounts/${hers}/operations?order=asc&limit=100`)
    return _embedded.records.find((o) => o.master_key_weight === 0)?.transaction_hash
  })
  write(
    'Make my wallet',
    'A new wallet from one passkey. The transaction that finishes it switches its ordinary key off',
    'ordinary',
    off,
    {
      of: hers,
    },
  )
}
{
  const link = minuteOf(Date.now()) + 7 * 1_440
  const { hash, id } = await did({ kind: 'send', coin: xlm, amount: units(25), to: '', link })
  write(
    'Send with a link',
    '25 XLM set aside for whoever has the link, back home in 7 days if nobody comes',
    'ml-dsa-65',
    hash,
  )
  const linkKey = me.w.linkKey(id)
  if (!linkKey) throw new Error('No key')
  const read = readLink(toTake('https://example.com', { network: 'testnet', key: linkKey }))
  const opened = read?.kind === 'take' ? readTake(read.text) : undefined
  if (!opened) throw new Error('Not a link')
  const held = await until('what’s behind the link', () => friend.w.behind(opened))
  const took = (await friend.w.take(opened, held)) as unknown as { hash?: string } | string | undefined
  await pause(5_000)
  type Did = {
    _embedded: { records: { type: string; transaction_hash: string; to?: string; amount?: string }[] }
  }
  const { _embedded } = await record<Did>(`/accounts/${hers}/payments?order=desc&limit=10`)
  const came = typeof took === 'object' && took?.hash ? took.hash : _embedded.records[0]?.transaction_hash
  write('Send with a link', 'The new wallet takes them', 'someone', came, { of: hers })
}

// ── Swap, lend, borrow ───────────────────────────────────────────────────────────────────────────────────────────

{
  const { hash } = await did({
    ...{ kind: 'swap', coin: xlm, into: usd, amount: units(500), moves: 100 },
    ...{ gets: '0', least: '0', route: '' },
  })
  write('Swap', '500 XLM for USDC on Aquarius, or everything back', 'ml-dsa-65', hash)
}
{
  const lent = await did({ kind: 'earn', does: 'lend', coin: theirs, amount: units(50) } as What)
  write('Lend', '50 USDC into Blend v2.1', 'ml-dsa-65', lent.hash)
  const out = await did({ kind: 'earn', does: 'take-out', coin: theirs, amount: units(20) } as What)
  write('Lend', '20 of them back out', 'ml-dsa-65', out.hash)
  const down = { coin: xlm, amount: units(500) }
  const loan = await did({ kind: 'earn', does: 'borrow', coin: theirs, amount: units(60), down } as What)
  write('Borrow', '60 USDC, with 500 XLM put down in the same approval', 'ml-dsa-65', loan.hash)
  const owed = (await readPool(net, guard)).mine?.owed[theirs.id] ?? 0n
  const all = { all: true, amount: `${owed + owed / 100n}` }
  const back = await did({ kind: 'earn', does: 'pay-back', coin: theirs, ...all } as What)
  write('Borrow', 'All of it paid back', 'ml-dsa-65', back.hash)
  const home = await did({ kind: 'earn', does: 'take-back', coin: xlm, amount: '0', all: true } as What)
  write('Borrow', 'And the XLM taken back', 'ml-dsa-65', home.hash)
}

// ── Coins and collectibles ───────────────────────────────────────────────────────────────────────────────────────

/** What a transaction asks for: a contract's function, or its first step. */
async function asks(hash: string) {
  type Did = { _embedded: { records: { type: string; parameters?: { value: string }[] }[] } }
  const [first] = (await record<Did>(`/transactions/${hash}/operations?limit=1`))._embedded.records
  const name = first?.parameters?.[1]?.value
  return name ? Buffer.from(name, 'base64').subarray(8).toString().replaceAll('\0', '') : (first?.type ?? '')
}
/**
 * A change of the wallet itself: a quantum-safe yes to the guard, and then what the address does about it. `is` names
 * the step that's the change. Without it, that's the yes.
 */
async function changes(feature: string, what: string, run: () => Promise<unknown>, is?: string) {
  await since(owner)
  const from = Date.now()
  await run()
  must(`${feature} (${JSON.stringify(me.w.get().change?.stopped ?? '')})`, !me.w.get().change?.stopped)
  await me.w.seen().catch(() => {})
  const said = await until(`${feature}: the yes`, async () => own.sent(guard, from).at(-1))
  await pause(6_000)
  const steps = [said, ...(await since(owner))]
  const all = steps.length > 1 ? { steps } : {}
  if (!is) return write(feature, what, 'ml-dsa-65', said, all)
  const did = await Promise.all(steps.map(asks))
  write(feature, what, 'one-time', steps[did.indexOf(is)], all)
}
await changes(
  'Add a coin',
  'Room for BLND, while the ordinary key stays off',
  () => me.w.change({ kind: 'coin', coin: LEND.testnet.reward }),
  'change_trust',
)
{
  const stones = STONES.testnet ?? ''
  const args = [new Address(owner).toScVal()]
  await does(maker, [Operation.invokeContractFunction({ contract: stones, function: 'mint', args })], true)
  const one = await until<Item>('the collectible', async () =>
    (await own.server.collectibles('testnet', { owner, guard })).items.find((i) => i.held === undefined),
  )
  await changes(
    'Collectibles',
    'The collection lets the wallet send its pieces',
    () => me.w.change({ kind: 'collection', collection: stones }),
    'approve_for_all',
  )
  const { hash } = await did({ kind: 'give', item: one, to: hers })
  write('Collectibles', `“${one.name}” goes to the other wallet`, 'ml-dsa-65', hash)
}

// ── The market: a coin, a round, a long ──────────────────────────────────────────────────────────────────────────

/** Room for a coin they never had is made on the way, as in the app. All of it belongs to what it was made for. */
async function roomFor(coin: string) {
  await since(owner)
  const from = Date.now()
  await me.w.change({ kind: 'coin', coin })
  must(`room for it (${JSON.stringify(me.w.get().change?.stopped ?? '')})`, !me.w.get().change?.stopped)
  await me.w.seen().catch(() => {})
  const said = await until('the yes for it', async () => own.sent(guard, from).at(-1))
  await pause(6_000)
  return [said, ...(await since(owner))]
}
const paying = { way: { route: '', costs: '0', moves: SWAP.usual } }
{
  const bitcoin = { id: STAND_INS[0], code: 'BTC' }
  const steps = await roomFor(bitcoin.id)
  const { hash } = await did({
    ...{ kind: 'swap', coin: usd, into: bitcoin, amount: units(25), moves: 100 },
    ...{ gets: '0', least: '0', route: '' },
  })
  const bought = 'Bitcoin for 25 USDC, on Stellar’s own exchange. Room for it was made on the way'
  write('Buy a coin', bought, 'ml-dsa-65', hash, { steps: [...steps, hash] })
}
const market = NOETHER.testnet
if (!market) throw new Error('No market for longs on Testnet')
const margin = { id: market.coin, code: 'USDC' }
{
  const steps = await roomFor(margin.id)
  const priceOf = async () => (await until('a price', pricesNow, 20)).BTC ?? 0n
  const goes = { kind: 'trade', by: 'noether', on: 'BTC', long: true, times: 5 } as const
  const at = await priceOf()
  const opened = await did({
    ...{ ...goes, does: 'open', coin: usd, amount: units(22), puts: units(20), ...paying },
    ...{ price: `${at}`, worst: `${worstOf(at, true)}` },
  })
  const opens = '$100 of Bitcoin with 20 USDC, five times long at Noether'
  write('Long or short', opens, 'ml-dsa-65', opened.hash, { steps: [...steps, opened.hash] })
  const o = await until(
    'it’s open',
    async () => (await readTrades(net, { guard })).open.find((x) => x.on === 'BTC'),
    30,
  )
  const now = await priceOf()
  const closed = await did({
    ...{ ...goes, does: 'close', id: o.id, version: o.version, coin: margin, part: 100 },
    ...{ amount: `${worthAt(o, now)}`, price: `${now}`, worst: `${worstOf(now, false)}` },
    least: `${leastBack(o, now, 100)}`,
  })
  write('Long or short', 'Closed again, and what it was worth is back', 'ml-dsa-65', closed.hash)
}
{
  const { hash } = await did({
    ...{ kind: 'earn', vault: 'pot', does: 'lend', coin: margin, amount: units(12) },
    pays: { coin: usd, amount: units(13), route: '', costs: '0', moves: SWAP.usual },
  } as What)
  const pot = '12 USDC into the pot that pays Noether’s traders when they win, and earns what they lose'
  write('The traders’ pot', pot, 'ml-dsa-65', hash)
}

/** Two wallets on two sides of one round, so one of them wins. */
const pots = ROUNDS.testnet?.at
if (!pots) throw new Error('No rounds on Testnet')
await does(ada, [Operation.payment({ destination: hers, asset: Asset.native(), amount: '150' })])
const seconds = () => Date.now() / 1_000
let round = nextRound('BTC', 5, seconds())
if (closesAt(round) - seconds() < 60) {
  await pause((closesAt(round) - seconds() + 2) * 1_000)
  round = nextRound('BTC', 5, seconds())
}
{
  const on = (side: Side) => ({ kind: 'bet', round, side, puts: units(5) }) as const
  const { hash } = await did({ ...on('up'), coin: usd, amount: units(5) })
  const up = '5 USDC on Bitcoin being higher when the five-minute round ends'
  write('Up or Down', up, 'ml-dsa-65', hash)
  const down = await did({ ...on('down'), coin: xlm, amount: units(100), ...paying }, friend.w)
  write('Up or Down', 'The other wallet puts 5 on lower, and pays in XLM', 'ml-dsa-65', down.hash, {
    of: hers,
  })
  log('L', `${roundName(round)} ends in ${Math.round(endsAt(round) - seconds())} s`)
}
/** Whoever was right gets both sides' money. Nobody has to ask for it: our server brings it. */
async function roundPaid() {
  await pause(Math.max(0, endsAt(round) - seconds()) * 1_000)
  const won = await until(
    'the round is paid out',
    async () => {
      for (const who of [owner, hers]) {
        const { rows: all } = await readHistory(net, who)
        const row = all.find((r) => r.kind === 'paid-out' && r.round?.name === roundName(round))
        if (row) return { who, hash: row.hash }
      }
    },
    400,
  )
  const first = won.who === owner
  const what = `${first ? 'Bitcoin was higher, so this address' : 'Bitcoin was lower, so the other wallet'} gets paid. Nobody had to ask`
  write('Up or Down', what, 'someone', won.hash, first ? {} : { of: hers })
}

// ── Another site ─────────────────────────────────────────────────────────────────────────────────────────────────

{
  const { secret } = await me.passkeys.read()
  const keys = new Person(Uint8Array.from(secret))
  const wallet = { network: 'testnet', owner, guard } as const
  await since(owner)
  const from = Date.now()
  await openFor({ stellar, server: own.server, keys, wallet, step: () => {} })
  await pause(5_000)
  const steps = [...own.sent(guard, from).slice(-1), ...(await since(owner))]
  const opens = 'The address opens for one visit, and lets in a key made for it'
  write('Other Stellar sites', opens, 'one-time', steps.at(-1), { steps })
  const visiting = await visitKey({ stellar, server: own.server, keys, wallet })
  if (!visiting) throw new Error('No key for the visit')
  const { sequence } = await readAccount(stellar, owner)
  const asked = new TransactionBuilder(new Account(owner, sequence.toString()), {
    ...{ fee: '10000', networkPassphrase: net.passphrase },
  })
    .addOperation(Operation.payment({ destination: ada.publicKey(), asset: Asset.native(), amount: '3' }))
    .setTimeout(120)
    .build()
  const given = await giveYes(
    stellar,
    await lookAt(stellar, asked.toXdr(), { owner, guard }),
    owner,
    visiting,
  )
  await stellar.ask((s) => s.sendTransaction(new Transaction(given.envelope, net.passphrase)))
  must('the site’s payment landed', (await follow(stellar, owner, given)) === 'landed')
  write('Other Stellar sites', 'A payment that a site asks for, signed with that key', 'one-time', given.hash)
  await until('it closed by itself', async () => {
    const a = await readAccount(stellar, owner)
    return !a.signers.some((s) => s.kind === 'key' && s.weight > 0)
  })
  await pause(6_000)
  const closing = (await since(owner)).filter((h) => h !== given.hash)
  const closes = 'The address closes again. This was signed before it opened'
  write(
    'Other Stellar sites',
    closes,
    'one-time',
    closing.at(-1),
    closing.length > 1 ? { steps: closing } : {},
  )
}

// ── Safety ───────────────────────────────────────────────────────────────────────────────────────────────────────

await changes('Backup words', '24 words become a second key of their own', () => me.w.saveWords(newWords()))
const laptop = device(own.server, own.url)
await laptop.w.start()
await changes('Another device', 'A laptop joins with its own key, by a link that works once', async () => {
  const link = readPairing(pairingText(await me.w.invite('Phone')))
  if (!link) throw new Error('Not a link')
  let seen = ''
  const never = new AbortController().signal
  const joining = laptop.w.makeKey(owner).then((k) =>
    laptop.w.join(
      link,
      k,
      async (l) => {
        seen = l
      },
      never,
      'Laptop',
    ),
  )
  const code = await me.w.code(link, never)
  if (!code) throw new Error('No code')
  must(
    'both show the same letters',
    (await until('its letters', async () => seen)) === letters(link.guard, code),
  )
  await me.w.letIn(code)
  await joining
})
must('the laptop is in', laptop.w.get().phase === 'open')
{
  const { hash } = await did({ kind: 'send', to: ada.publicKey(), coin: xlm, amount: units(2) }, laptop.w)
  write('Another device', 'The laptop pays, with its own key', 'ml-dsa-65', hash)
}
{
  const gone = laptop.w.get().wallet?.key ?? ''
  const keep = (await me.w.health()).keys.filter((k) => k !== gone)
  await changes('Shut out a device', 'The laptop is lost, so its key goes', () =>
    me.w.change({ kind: 'remove', keys: [gone], keep }),
  )
  const said = await laptop.w
    .prepare({ kind: 'send', to: ada.publicKey(), coin: xlm, amount: units(1) })
    .then((p) => laptop.w.pay(p))
    .then(async (id) => {
      while (isRunning(now(id, laptop.w))) await pause(100)
      return now(id, laptop.w).no?.code ?? 'it went'
    })
    .catch((e) => (e as { reason?: { code?: string } }).reason?.code ?? String(e))
  must(`the guard turns the laptop down (${said})`, said === 'key-removed')
  refused.push({ feature: 'Shut out a device', what: 'The lost laptop tries to pay', said })
  log('L', `the lost laptop tries to pay: ${said}`)
}

// ── Dollars to another network, and back ─────────────────────────────────────────────────────────────────────────

let cast = (...args: string[]) =>
  execFileSync('cast', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
const other = `0x${Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex')}`
let there = ''
try {
  there = cast('wallet', 'address', '--private-key', other)
} catch {
  cast = () => ''
  there = `0x${Buffer.from(crypto.getRandomValues(new Uint8Array(20))).toString('hex')}`
}
{
  const out = await did({
    ...{ kind: 'out', coin: usd, amount: units(12), there: 'arc', to: there },
    fee: String(await feeTo('testnet', 'arc', false)),
  } as What)
  write(
    'To another network',
    '12 USDC to an address on Arc, through Circle’s CCTP',
    'ml-dsa-65',
    out.a.mid?.hash ?? out.hash,
    {
      ...(out.a.end?.there && { there: out.a.end.there }),
    },
  )
}
if (cast('--version')) {
  const { rpc, chain } = placeAt('testnet', 'arc')
  const wallet: OtherWallet = {
    request: async ({ method, params = [] }) => {
      if (method === 'eth_requestAccounts' || method === 'eth_accounts') return [there.toLowerCase()]
      if (method === 'eth_chainId') return `0x${chain.toString(16)}`
      if (method.startsWith('wallet_')) return null
      const { to, data } = params[0] as { to: string; data: string }
      return cast('send', to, data, '--rpc-url', rpc[0] ?? '', '--private-key', other, '--async')
    },
  }
  const [home, way, by] = [
    await has(usd.id),
    await wayIn('testnet', 'arc', 5_000_000n),
    await addressIn(wallet),
  ]
  const id = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('hex')
  const left = await bringHere({
    ...{ network: 'testnet', wallet, way, from: 'arc', on: () => {} },
    say: { id, owner, guard, from: 'arc', by, units: '5000000' },
    announce: (a) => own.server.announce('testnet', a),
  })
  await own.server.sent('testnet', id, left)
  await until('it’s home', async () => (await has(usd.id)) - home === 50_000_000n, 180)
  const here = await until('and our server knows', async () => {
    const c = await own.server.comingAt('testnet', id)
    return c?.state === 'here' ? c.here : undefined
  })
  write('From another network', '5 USDC home from Arc, to the same Stellar address', 'someone', here, {
    there: left,
  })
}

await roundPaid()

// ── Leaving ──────────────────────────────────────────────────────────────────────────────────────────────────────

{
  const from = Date.now()
  await friend.w.change({ kind: 'leave', to: (await fund()).publicKey() })
  must(`she left (${JSON.stringify(friend.w.get().change?.stopped)})`, friend.w.get().change?.step === 'done')
  await pause(6_000)
  const { _embedded } = await record<{ _embedded: { records: { hash: string; created_at: string }[] } }>(
    `/accounts/${hers}/transactions?order=desc&limit=20`,
  )
  // The round's payout can be only seconds older, and it's written down already.
  const hashes = _embedded.records
    .filter((r) => Date.parse(r.created_at) > from - 5_000 && !rows.some((x) => x.hash === r.hash))
    .map((r) => r.hash)
  // No signature of the guard's: the way out was agreed to ahead, and only her own keys can open the safe it lies in.
  const leaves = 'The other wallet goes back to an ordinary key, and out of Stillmine'
  write('Leaving', leaves, 'one-time', hashes[0], { of: hers, steps: hashes.reverse() })
}

// ── Written down ─────────────────────────────────────────────────────────────────────────────────────────────────

for (const r of rows)
  r.at = await until(`${r.feature} on Stellar’s record`, async () => {
    const t = await record<{ created_at?: string; successful?: boolean }>(`/transactions/${r.hash}`)
    return t.successful ? t.created_at : undefined
  })
const at = join(import.meta.dirname, '../../../proof')
const checker = join(at, 'check.mjs')
mkdirSync(at, { recursive: true })
const { factory, horizon, rpc } = net
const all = {
  ...{ network: 'testnet', horizon, rpc: rpc[0], factory },
  ...{ rounds: pots, address: owner, guard, other: { address: hers, guard: herGuard }, rows, refused },
}
writeFileSync(join(at, 'testnet.json'), `${JSON.stringify(all, null, 2)}\n`)
// It asks Stellar what moved, writes that beside each one, and stops us here if anything isn't as it says.
execFileSync('node', [checker, '--write'], { stdio: 'inherit' })
log(
  'L',
  `${rows.length} of them written down in ${((Date.now() - begun) / 60_000).toFixed(1)} minutes: ${owner}`,
)
own.kill()
process.exit(0)
