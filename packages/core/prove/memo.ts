/**
 * Paying an exchange through a one-time address, on testnet, with everything going wrong on purpose. Every "exchange"
 * here is a real testnet account that says it needs a memo. `pnpm prove:memo <which…>`, two at a time at most.
 */
import {
  Account,
  Address,
  Keypair,
  MuxedAccount,
  nativeToScVal,
  Operation,
  TransactionBuilder,
  type xdr,
} from '@stellar/stellar-sdk'
import { asset, coinContract, readAccount, send } from '../src/chain/index.ts'
import type { Action, Memo, Send } from '../src/flow/index.ts'
import { needsHelper } from '../src/flow/index.ts'
import type { Passkeys } from '../src/keys/passkey.ts'
import { readHistory } from '../src/read/home.ts'
import { readAccount as holds } from '../src/read/index.ts'
import type { OurServer } from '../src/server/index.ts'
import type { Kept, Wallet } from '../src/wallet/index.ts'
import { device as blank } from './device.ts'
import { house } from './house.ts'
import { fund, log, must, net, ONE, stellar } from './kit.ts'

/** Several at once share one wallet. */
const which = process.argv.slice(2)
if (!which.length) which.push('coin')
const own = house(Number(process.env.PORT ?? 8801))
await own.up()
const pause = (ms: number) => new Promise((d) => setTimeout(d, ms))

const device = (keys?: Passkeys, kept?: Kept, server: OurServer = own.server) =>
  blank(server, own.url, keys, kept)

/** An ordinary transaction by these accounts. The first one pays. */
async function classic(keys: Keypair[], ...operations: xdr.Operation[]) {
  const [first] = keys as [Keypair]
  const { sequence } = await readAccount(stellar, first.publicKey())
  const t = new TransactionBuilder(new Account(first.publicKey(), sequence.toString()), {
    fee: '10000',
    networkPassphrase: net.passphrase,
  }).setTimeout(60)
  for (const o of operations) t.addOperation(o)
  const built = t.build()
  built.sign(...keys)
  return send(stellar, built)
}

const [exchange, issuer, bank] = await Promise.all([fund(), fund(), fund()])
const COIN = `TRY:${issuer.publicKey()}`
const it = { id: COIN, code: 'TRY' }
const xlm = { id: 'native', code: 'XLM' }
const shop = exchange.publicKey()
const limit = (l: string) => classic([exchange], Operation.changeTrust({ asset: asset(COIN), limit: l }))
await classic(
  [exchange, issuer],
  Operation.manageData({ name: 'config.memo_required', value: '1' }),
  Operation.changeTrust({ asset: asset(COIN) }),
  Operation.payment({ source: issuer.publicKey(), destination: shop, asset: asset(COIN), amount: '10' }),
)

const me = device()
await me.w.start()
await me.w.create('testnet')
await me.w.confirmKey()
const owner = me.w.get().wallet?.owner ?? ''
must('a wallet', !!owner)
if (which.some((w) => !['xlm', 'muxed', 'refund'].includes(w))) {
  await me.w.change({ kind: 'coin', coin: COIN })
  must(
    `the coin is in ${JSON.stringify(me.w.get().change?.stopped ?? '')}`,
    me.w.get().change?.step === 'done',
  )
  await me.w.seen()
  await classic([issuer], Operation.payment({ destination: owner, asset: asset(COIN), amount: '50' }))
}
await classic([bank], Operation.payment({ destination: owner, asset: asset('native'), amount: '20' }))
log('M', 'a wallet with money', owner)

const has = async (who: string, coin: string) =>
  Number((await holds(net, who)).coins.find((c) => c.id === coin)?.amount ?? 0)
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9
/** Lets them take only this much more. */
const roomFor = async (more: number) => limit(String((await has(shop, COIN)) + more))
/** Horizon runs a moment behind. */
async function soon(what: string, ok: () => Promise<boolean>) {
  for (let i = 0; i < 20; i++) {
    if (await ok().catch(() => false)) return
    await pause(1_000)
  }
  throw new Error(`Not true: ${what}`)
}
const now = (id: string, w: Wallet = me.w) => w.get().actions.find((a) => a.id === id) as Action
async function when(id: string, ok: (a: Action) => boolean, w = me.w) {
  const until = Date.now() + 150_000
  for (let a = now(id, w); !ok(a); a = now(id, w)) {
    if (a.state === 'failed' || a.state === 'done' || Date.now() > until)
      throw new Error(`Never seen: ${JSON.stringify({ ...a, job: undefined })}`)
    await pause(20)
  }
  return now(id, w)
}
async function pay(coin: Send['coin'], amount: bigint, memo?: Memo, to = shop) {
  const what: Send = { kind: 'send', coin, amount: amount.toString(), to, ...(memo && { memo }) }
  must('it needs a one-time address', needsHelper(what))
  return me.w.pay(await me.w.prepare(what))
}
const since = (a: Action) => `${((a.since - a.at) / 1000).toFixed(1)} s`
/** The payment that reached them, as anyone can read it. */
async function arrived(amount: string) {
  const r = await fetch(`${net.horizon}/accounts/${shop}/payments?order=desc&limit=5&join=transactions`)
  type P = {
    amount?: string
    to?: string
    to_muxed?: string
    transaction: { memo?: string; memo_type: string }
  }
  const { _embedded } = (await r.json()) as { _embedded: { records: P[] } }
  return _embedded.records.find((p) => p.to === shop && Number(p.amount) === Number(amount))
}
/** Home says there's something at an old address, and the passkey brings it. */
async function fetchLeft(helper: string) {
  for (let i = 0; ; i++) {
    const left = (await own.server.home('testnet', owner)).leftovers?.find((l) => l.helper === helper)
    if (left) {
      must('fetched', await me.w.fetchBack(left))
      return
    }
    if (i > 80) throw new Error('Home never said so')
    await pause(1_000)
  }
}
async function invoke(key: Keypair, contract: string, name: string, args: xdr.ScVal[]) {
  const { sequence } = await readAccount(stellar, key.publicKey())
  const t = new TransactionBuilder(new Account(key.publicKey(), sequence.toString()), {
    fee: '1000000',
    networkPassphrase: net.passphrase,
  })
    .addOperation(Operation.invokeContractFunction({ contract, function: name, args }))
    .setTimeout(60)
    .build()
  const ready = await stellar.ask((s) => s.prepareTransaction(t))
  ready.sign(key)
  return send(stellar, ready)
}
const text = (value: string): Memo => ({ kind: 'text', value })
const id = (value: string): Memo => ({ kind: 'id', value })

const proofs: Record<string, () => Promise<void>> = {
  async coin() {
    const [before, coins] = await Promise.all([has(owner, 'native'), has(owner, COIN)])
    const a = await when(await pay(it, 7n * ONE, id('18446744073709551615')), (x) => x.state === 'done')
    must('paid, not brought back', !a.back)
    log('M', `7 TRY with the largest number memo, done in ${since(a)}`, a.end?.hash)
    await soon('it arrived with its memo', async () => {
      const p = await arrived('7')
      return p?.transaction.memo_type === 'id' && p.transaction.memo === '18446744073709551615'
    })
    await soon('exactly 7 are gone', async () => near(await has(owner, COIN), coins - 7))
    must('and every XLM came home', near(await has(owner, 'native'), before))
    const { rows } = await readHistory(net, owner)
    const mine = rows.filter((r) => r.coin?.id === COIN && r.kind === 'sent')
    must(
      `one row in the history: ${JSON.stringify(rows.slice(0, 3))}`,
      mine[0]?.who === shop &&
        mine[0].memo?.value === '18446744073709551615' &&
        !mine[0].halfway &&
        rows.filter((r) => r.hash === a.end?.hash).length === 1,
    )
    must('nothing shown as money arriving', rows[0]?.hash === a.end?.hash)
    log('M', 'one row in the public history, with who and which memo')
  },

  async xlm() {
    const a = await when(await pay(xlm, 3n * ONE, text('Ada’s deposit 0042')), (x) => x.state === 'done')
    await soon('it arrived as words', async () => {
      const t = (await arrived('3'))?.transaction
      return t?.memo_type === 'text' && t.memo === 'Ada’s deposit 0042'
    })
    log('M', `3 XLM with words, done in ${since(a)}`, a.end?.hash)
    const { rows } = await readHistory(net, owner)
    must('one row', rows[0]?.kind === 'sent' && Number(rows[0].amount) === 3 && rows[0].who === shop)
  },

  async muxed() {
    const to = new MuxedAccount(new Account(shop, '0'), '987654321').accountId()
    const a = await when(await pay(xlm, 2n * ONE, undefined, to), (x) => x.state === 'done')
    await soon('it arrived with the number inside', async () => (await arrived('2'))?.to_muxed === to)
    log('M', `2 XLM to an M… address, done in ${since(a)}`, a.end?.hash)
    const { rows } = await readHistory(net, owner)
    must('the row says where', rows[0]?.who === to)
  },

  /** They can't take that much. It waits, comes back when asked, and the next one goes through on a second try. */
  async closed() {
    await roomFor(2)
    const [before, coins] = await Promise.all([has(owner, 'native'), has(owner, COIN)])
    const first = await pay(it, 5n * ONE, id('1'))
    const a = await when(first, (x) => !!x.stuck)
    must('it says why', a.stuck?.code === 'not-accepted' && a.state === 'halfway' && !a.byHand)
    log('M', `they didn't take it, known after ${since(a)}`)
    await soon('5 are out of the wallet', async () => near(await has(owner, COIN), coins - 5))
    const halfway = (await readHistory(net, owner)).rows[0]
    must('the public record says it’s halfway', halfway?.halfway?.number === first)
    await me.w.choose(a, 'back')
    const b = await when(first, (x) => x.state === 'done')
    must('brought back', b.back === true)
    await soon(
      'all of it is home',
      async () => near(await has(owner, COIN), coins) && near(await has(owner, 'native'), before),
    )
    must('and the history says so', (await readHistory(net, owner)).rows[0]?.kind === 'back')
    log('M', 'brought back, every coin and every XLM', b.end?.hash)

    const second = await pay(it, 5n * ONE, id('2'))
    const c = await when(second, (x) => !!x.stuck)
    await roomFor(500)
    await me.w.choose(c, 'finish')
    const d = await when(second, (x) => x.state === 'done')
    must('paid this time', !d.back)
    log('M', 'the next one: refused, then paid on a second try', d.end?.hash)
  },

  /** Our server dies while the money is halfway, and comes back. */
  async dies() {
    const theirs = await has(shop, COIN)
    const one = await pay(it, 2n * ONE, id('3'))
    await when(one, (x) => !!x.sent)
    own.kill()
    log('M', 'our server killed with the money on its way')
    await pause(3_000)
    await own.up()
    const a = await when(one, (x) => x.state === 'done')
    must('paid', !a.back)
    for (let i = 0; i < 40 && (await own.server.ask('testnet', one))?.type !== 'ended'; i++) await pause(500)
    must('our server knows how it ended', (await own.server.ask('testnet', one))?.type === 'ended')
    await soon('once', async () => near(await has(shop, COIN), theirs + 2))
    log('M', `it came back and finished, ${since(a)}`, a.end?.hash)
  },

  /** Our server dies and stays dead. The device does the second half itself. */
  async alone() {
    const theirs = await has(shop, COIN)
    const one = await pay(it, 2n * ONE, id('4'))
    await when(one, (x) => !!x.sent)
    own.kill()
    const a = await when(one, (x) => x.state === 'done')
    must('paid', !a.back)
    await soon('once', async () => near(await has(shop, COIN), theirs + 2))
    log('M', `our server gone for good: the device paid them itself, ${since(a)}`, a.end?.hash)
    await own.up()
    for (let i = 0; i < 40 && (await own.server.ask('testnet', one))?.type !== 'ended'; i++) await pause(500)
    must('back a day later, it doesn’t pay again', (await own.server.ask('testnet', one))?.type === 'ended')
  },

  /** Every paper is gone, on the device and on our server. */
  async lost() {
    await roomFor(2)
    const coins = await has(owner, COIN)
    const one = await pay(it, 5n * ONE, id('5'))
    const a = await when(one, (x) => !!x.stuck)
    own.kill()
    const again = device(me.passkeys, me.kept(), { ...own.server, ask: async () => undefined })
    await again.w.start()
    must('it knows nothing', again.w.get().actions.length === 0)
    const row = (await readHistory(net, owner)).rows[0]
    if (!row?.halfway || !row.coin) throw new Error('Not in the public record')
    const { address: helper, number } = row.halfway
    must('it’s the same one', helper === a.job.onward?.helper)
    must(
      'fetched back with the passkey alone',
      await again.w.fetchBack({ helper, number, coin: row.coin.id }),
    )
    await soon('all of it is home', async () => near(await has(owner, COIN), coins))
    log('M', 'everything lost: one passkey and the public record brought it back')
  },

  /** A stranger sends the one-time address a speck of the coin, so it can't be closed. It pays all the same. */
  async speck() {
    for (const way of ['back', 'finish'] as const) {
      await roomFor(2)
      const [coins, theirs] = await Promise.all([has(owner, COIN), has(shop, COIN)])
      const one = await pay(it, 5n * ONE, id('6'))
      const a = await when(one, (x) => !!x.stuck)
      const helper = a.job.onward?.helper ?? ''
      await classic(
        [issuer],
        Operation.payment({ destination: helper, asset: asset(COIN), amount: '0.0000001' }),
      )
      if (way === 'finish') await roomFor(500)
      await me.w.choose(a, way)
      const b = await when(one, (x) => x.state === 'done')
      must('as chosen', !!b.back === (way === 'back'))
      await soon('exactly the amount moved', async () =>
        way === 'back'
          ? near(await has(owner, COIN), coins)
          : near(await has(shop, COIN), theirs + 5) && near(await has(owner, COIN), coins - 5),
      )
      log('M', `a speck of dust at the address: ${way} went through all the same, ${since(b)}`, b.end?.hash)
      await fetchLeft(helper)
      await soon(
        'and the speck came home',
        async () => (await has(owner, COIN)) > (way === 'back' ? coins : coins - 5),
      )
      log('M', 'what was left there came home with the passkey')
    }
  },

  /** The exchange sends money back to where it came from, long after that address has closed. */
  async refund() {
    const a = await when(await pay(xlm, 3n * ONE, id('8')), (x) => x.state === 'done')
    const helper = a.job.onward?.helper ?? ''
    await classic([exchange], Operation.createAccount({ destination: helper, startingBalance: '2.5' }))
    await fetchLeft(helper)
    await soon('it reads as money received', async () => {
      const [first, second] = (await readHistory(net, owner)).rows
      // The one-time address pays Stellar for the trip home out of what it got.
      const came = first?.kind === 'received' && near(Number(first.amount), 2.5 - 0.00001)
      return came && second?.kind === 'sent' && second.who === shop
    })
    log('M', 'a refund to a closed address: seen, fetched, and in the history')
  },

  /** A thief writes payments of nothing into the record, from the owner to a look-alike. */
  async nothing() {
    const thief = (await fund()).publicKey()
    const before = (await readHistory(net, owner)).rows.length
    // XLM, because everyone can hold it: Stellar won't move even nothing of a coin the other side hasn't added.
    await invoke(bank, coinContract('native', net.passphrase), 'transfer_from', [
      new Address(bank.publicKey()).toScVal(),
      new Address(owner).toScVal(),
      new Address(thief).toScVal(),
      nativeToScVal(0n, { type: 'i128' }),
    ])
    await pause(6_000)
    const r = await fetch(`${net.horizon}/accounts/${owner}/operations?order=desc&limit=3`)
    must('Stellar’s record has it', (await r.text()).includes(thief))
    const { rows } = await readHistory(net, owner)
    must('ours doesn’t', rows.length === before && !rows.some((x) => x.who === thief))
    log('M', 'a payment of nothing to a look-alike: in Stellar’s record, never in ours')
  },

  /** What our server must never carry. */
  async greedy() {
    const { approveHelped, prepareSend } = await import('../src/send/index.ts')
    const { sealingKey, signingKey } = await import('../src/keys/derive.ts')
    const { secret } = await me.passkeys.read()
    const keys = { signing: signingKey(secret), sealing: sealingKey(secret) }
    const w = me.w.get().wallet
    if (!w) return
    const what: Send = { kind: 'send', coin: it, amount: (2n * ONE).toString(), to: shop, memo: id('7') }
    const p = await prepareSend(stellar, { guard: w.guard, owner, what })
    const job = approveHelped(stellar, p, w, keys, p.block)
    const { onward: o } = job
    if (!o) return
    const stranger = Keypair.random().publicKey()
    const back = o.papers.back ?? []
    const tricks: Record<string, Partial<typeof o>> = {
      'another receiver': { to: stranger },
      'another amount': { amount: (3n * ONE).toString() },
      'another coin': { coin: 'native' },
      'another memo': { memo: id('8') },
      'another address in between': { helper: stranger },
      'a paper missing': { papers: { ...o.papers, back: back.slice(1) } },
      'a kind of paper missing': { papers: { finish: o.papers.finish, back } },
      'a paper unsigned': { papers: { ...o.papers, back: [...back.slice(0, -1), back[0] as string] } },
      'papers for later': { from: o.from + 1_000 },
      'papers for before': { from: o.from - 1_000 },
    }
    for (const [name, change] of Object.entries(tricks)) {
      const r = await own.server.hand({ ...job, onward: { ...o, ...change } })
      must(`refused: ${name} (${JSON.stringify(r)})`, r.type === 'refused' && r.reason.code === 'not-allowed')
      log('M', `refused: ${name}`, r.type === 'refused' ? r.reason.detail : '')
    }
    const { onward: _, ...without } = job
    const r = await own.server.hand(without)
    must(`refused: no papers at all (${JSON.stringify(r)})`, r.type === 'refused')
    // The real one still goes, and nobody without its word can turn it around.
    must('the real one is taken', (await own.server.hand(job)).type === 'taken')
    const wrong = await own.server.choose('testnet', job.id, { way: 'back', word: '0'.repeat(32) }).then(
      () => 'yes',
      () => 'no',
    )
    must('a stranger can’t bring it back', wrong === 'no')
    for (let i = 0; i < 60 && (await own.server.ask('testnet', job.id))?.type !== 'ended'; i++)
      await pause(500)
    const end = await own.server.ask('testnet', job.id)
    must(`paid (${JSON.stringify(end)})`, end?.type === 'ended' && end.way === 'finish')
    must('and its word was never told', !JSON.stringify(end).includes(o.word))
  },
}

for (const name of which) {
  const proof = proofs[name]
  if (!proof) throw new Error(`One of: ${Object.keys(proofs).join(' ')}`)
  await proof()
  log('M', `${name}: PASSED`)
}
own.kill()
process.exit(0)
