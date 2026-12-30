/**
 * Changes locked wallets through our own server on Stellar's Testnet, and breaks things at the worst moment.
 * `pnpm prove:change`, or some of: keys, coin, drop, renewals, asleep, wakes, server, alone, both, spare,
 * bare, thief, lent, behind, liar, swapped, gone, slept, two, leave, goodbye, greedy, over, sleepy, burned
 */
import {
  Account,
  Address,
  Asset,
  Keypair,
  nativeToScVal,
  Operation,
  type Transaction,
  TransactionBuilder,
  xdr,
} from '@stellar/stellar-sdk'
import {
  approval,
  asOwner,
  block,
  carry,
  codeKey,
  coinContract,
  contractKey,
  does,
  during,
  fair,
  findWay,
  guardCalls,
  hex,
  leaseEnd,
  openSafe,
  payFor,
  readAccount,
  readGuard,
  readPermissions,
  rest,
  type Stellar,
  sealTo,
  send,
  signedFor,
  strongKey,
  strongKeys,
  type Tree,
  toJob,
  touches,
  renewals as waitingRenewals,
  wake,
  withQuantumKey,
} from '../src/chain/index.ts'
import {
  achieved,
  addKey,
  change,
  deviceCode,
  health,
  type Locked,
  standing,
  type Want,
} from '../src/change/index.ts'
import { DEAREST, PAPERS, RESERVE, USDC } from '../src/config/index.ts'
import { begin, finish, protectedNow } from '../src/make/index.ts'
import { approve, prepareSend } from '../src/send/index.ts'
import type { ChangePapers, OurServer } from '../src/server/index.ts'
import { house } from './house.ts'
import { fund, log, must, net, ONE, Payer, Person, stellar, XLM } from './kit.ts'
import { act, deployLiar } from './liar.ts'
import { make, prepare, reopen } from './wallet.ts'

/** Two halves can run side by side: give the second another number. */
const PORT = Number(process.env.PORT ?? 8792)
const main = house(PORT)
const pause = (ms: number) => new Promise((d) => setTimeout(d, ms))
/** What `reopen` never reads. */
const wait1 = { grants: [], renewals: [], oldKey: Keypair.random() }
const usdc = coinContract(USDC.testnet, net.passphrase)
/** As long as a permission can last. */
const lease = leaseEnd(await block(stellar))

async function wallet(who: string, server: OurServer, me: Person): Promise<Locked> {
  const making = begin(stellar, me, Date.now())
  await finish({ stellar, server, keys: me, making })
  must('protected', await protectedNow(stellar, making.owner, making.guard))
  log(who, 'wallet made', making.owner)
  return { network: 'testnet', owner: making.owner, guard: making.guard }
}

async function changes(who: string, server: OurServer, keys: Person, w: Locked, want: Want) {
  const t = Date.now()
  const at = () => `${((Date.now() - t) / 1000).toFixed(1)}s`
  const seen: string[] = []
  await change({
    stellar,
    server,
    keys,
    wallet: w,
    want,
    step: (s) => seen.at(-1)?.startsWith(s) || seen.push(`${s} ${at()}`),
  })
  log(who, `${want.kind}: ${seen.join(', ')}`)
}

/** Closed, with all six papers, and no key of anyone's left on it. */
async function sound(w: Locked) {
  const a = await readAccount(stellar, w.owner)
  const on = a.signers.filter((s) => s.weight > 0)
  must(
    'old key off, six papers, nothing else',
    a.oldKey === 0 && on.length === PAPERS && on.every((s) => s.kind === 'approved'),
  )
}

async function pays(
  server: OurServer,
  w: Locked,
  by: Person,
  units = ONE,
  coin = { id: 'native', code: 'XLM' },
  to = shop.publicKey(),
) {
  const what = { kind: 'send', coin, amount: units.toString(), to } as const
  const ready = await prepareSend(stellar, {
    network: w.network,
    owner: w.owner,
    guard: w.guard,
    what,
  } as never)
  const job = approve(stellar, ready, w.guard, by, ready.block)
  let r = await server.hand(job)
  while (r.type === 'taken' || r.type === 'sent') {
    await pause(500)
    r = (await server.ask('testnet', job.id)) ?? r
  }
  return r
}

/** Words added without opening anything. They alone cut the phone off, and the phone is out of everything. */
async function keys() {
  const { server } = main
  const [phone, words] = [new Person(), new Person()]
  const w = await wallet('K', server, phone)
  await addKey({ stellar, server, keys: phone, wallet: w, add: deviceCode(words, w.guard) })
  must('two keys', (await readGuard(stellar, w.guard))?.keys.length === 2)
  log('K', 'words added')
  await addKey({ stellar, server, keys: phone, wallet: w, add: deviceCode(words, w.guard) })
  await changes('K', server, words, w, { kind: 'remove', keys: [phone.name], keep: [words.name] })
  await sound(w)
  const no = await pays(server, w, phone)
  must('the removed phone can’t pay', no.type === 'refused')
  await change({ stellar, server, keys: phone, wallet: w, want: { kind: 'renew' } }).then(
    () => must('the removed phone can’t change anything', false),
    (e) => must(`refused as a removed key (${e.reason?.code})`, e.reason?.code === 'key-removed'),
  )
  must('the words pay', (await pays(server, w, words)).type === 'happened')
  must('all is fine', (await standing({ stellar, server: main.server, keys: words, wallet: w })) === 'fine')
}

/** An ordinary account does something classic. */
async function ordinary(key: Keypair, ...operations: ReturnType<typeof Operation.payment>[]) {
  const { sequence } = await readAccount(stellar, key.publicKey())
  const t = new TransactionBuilder(new Account(key.publicKey(), sequence.toString()), {
    fee: '10000',
    networkPassphrase: net.passphrase,
  }).setTimeout(60)
  for (const o of operations) t.addOperation(o)
  const built = t.build()
  built.sign(key)
  return send(stellar, built)
}

/** A coin nobody ever gave a contract, and one whose contract fell asleep. Both arrive, and the first is sent on. */
async function coin() {
  const { server } = main
  const me = new Person()
  const issuer = await fund()
  const fresh = new Asset('FRESH', issuer.publicKey())
  const id = `FRESH:${issuer.publicKey()}`
  const [w, holder] = await Promise.all([wallet('C', server, me), fund()])
  await ordinary(holder, Operation.changeTrust({ asset: fresh }))
  await ordinary(issuer, Operation.payment({ destination: holder.publicKey(), asset: fresh, amount: '100' }))
  await changes('C', server, me, w, { kind: 'coin', coin: id })
  await sound(w)
  const [p] = await readPermissions(stellar, [coinContract(id, net.passphrase)], w.owner, w.guard)
  must('the guard may send the new coin', !!p && p.amount > 0n)
  await ordinary(holder, Operation.payment({ destination: w.owner, asset: fresh, amount: '5' }))
  must(
    'sent on',
    (await pays(server, w, me, 2n * ONE, { id, code: 'FRESH' }, holder.publicKey())).type === 'happened',
  )
  log('C', 'a coin with no contract before: accepted, received and sent on')
  const [asleep] = await sleeping()
  if (!asleep) return log('C', 'no sleeping coin on testnet right now, so that part is not proven')
  await changes('C', server, me, w, { kind: 'coin', coin: asleep })
  await sound(w)
  log('C', 'a coin whose contract was asleep: accepted')
}

/** An empty coin comes off the address again. One with something in it doesn't, however late that came. */
async function drop() {
  const { server } = main
  const me = new Person()
  const issuer = await fund()
  const old = new Asset('OLD', issuer.publicKey())
  const id = `OLD:${issuer.publicKey()}`
  const [w, holder] = await Promise.all([wallet('D', server, me), fund()])
  // Our server only knows a coin somebody holds.
  await ordinary(holder, Operation.changeTrust({ asset: old }))
  await ordinary(issuer, Operation.payment({ destination: holder.publicKey(), asset: old, amount: '100' }))
  const has = async () => (await health(stellar, server, w)).coins.some((c) => c.id === id)
  const gets = (amount: string) =>
    ordinary(issuer, Operation.payment({ destination: w.owner, asset: old, amount }))
  const out = { kind: 'drop', coin: id } as const
  const no = (server: OurServer) =>
    change({ stellar, server, keys: me, wallet: w, want: out }).then(
      () => 'done',
      (e) => e?.reason?.detail,
    )
  await changes('D', server, me, w, { kind: 'coin', coin: id })
  await gets('5')
  must('with some left it says so', (await no(server)) === 'coin-left')
  const code = { id, code: 'OLD' }
  must('all of it sent', (await pays(server, w, me, 5n * ONE, code, issuer.publicKey())).type === 'happened')
  // Somebody pays them a little after everything was signed, and before our server sends it.
  const late: OurServer = {
    ...server,
    change: async (n, papers) => {
      await gets('0.0000001')
      return server.change(n, papers)
    },
  }
  must('a speck that came in between keeps it', (await no(late)) === 'coin-stays')
  await sound(w)
  must('and that can be sent', (await pays(server, w, me, 1n, code, issuer.publicKey())).type === 'happened')
  const before = await readAccount(stellar, w.owner)
  await changes('D', server, me, w, out)
  await sound(w)
  const after = await readAccount(stellar, w.owner)
  must('it is gone', !(await has()) && after.things === before.things - 1)
  must(
    'XLM still goes out',
    (await pays(server, w, me, ONE, { id: 'native', code: 'XLM' }, shop.publicKey())).type === 'happened',
  )
  await changes('D', server, me, w, { kind: 'coin', coin: id })
  must('and it can come back', await has())
  log('D', 'an empty coin came off the address, and Stellar holds one deposit less')
}

/** Old test coins whose contract nobody used for a week. */
async function sleeping() {
  let url = `${net.horizon}/assets?limit=200&order=asc`
  for (let page = 0; page < 15; page++) {
    const { _embedded, _links } = (await (await fetch(url)).json()) as {
      _embedded: {
        records: { asset_code: string; asset_issuer: string; flags: { auth_required: boolean } }[]
      }
      _links: { next: { href: string } }
    }
    const ids = _embedded.records.flatMap((r) =>
      r.flags.auth_required ? [] : [`${r.asset_code}:${r.asset_issuer}`],
    )
    const { asleep } = await rest(
      stellar,
      ids.map((i) => contractKey(i, net.passphrase)),
    )
    const names = new Set(asleep.map((k) => k.toXdr('base64')))
    const found = ids.filter((i) => names.has(contractKey(i, net.passphrase).toXdr('base64')))
    // The proofs that run side by side each take their own from the end of this.
    if (found.length > 5) return found
    url = _links.next.href
  }
  return []
}

/** The server renews with nobody there, but never more often than a wallet can need. */
async function renewals() {
  const own = house(PORT + 4, { LOOK: '4000', APART: '12', SOON: '9999999', RENEWS: '1' })
  await own.up()
  const me = new Person()
  const w = await wallet('N', own.server, me)
  await change({ stellar, server: own.server, keys: me, wallet: w, want: { kind: 'renew' }, every: 12 })
  const ends = async () => (await readPermissions(stellar, [XLM], w.owner, w.guard))[0]?.until ?? 0
  const before = await ends()
  // For a moment after a change, our server still names the old ones, due in months.
  const soon = (await stellar.ask((s) => s.getLatestLedger())).sequence + 100
  let waiting = await own.server.renewals('testnet', w.owner)
  for (let i = 0; i < 20 && !waiting.every((r) => r.starts < soon); i++) {
    await pause(1_000)
    waiting = await own.server.renewals('testnet', w.owner)
  }
  must('it says when', waiting.length === 4 && waiting.every((r) => r.starts > 0 && r.starts < soon))
  const t = Date.now()
  while ((await ends()) <= before && Date.now() - t < 120_000) await pause(1_000)
  const after = await ends()
  must('renewed with nobody there', after > before)
  log('N', `the server renewed it alone: ends ${after - before} blocks later`)
  // The next one is due a minute later. Anyone can write themselves renewals like that, and we'd pay for each.
  const next = (waiting[1]?.starts ?? 0) + 5
  while ((await stellar.ask((s) => s.getLatestLedger())).sequence < next) await pause(1_000)
  must('the next one is put off', (await ends()) === after)
  must('and still kept', (await own.server.renewals('testnet', w.owner)).length === 3)
  log('N', 'one too soon after it was put off, not sent')
  own.kill()
}

async function asleep() {
  const names = await sleeping()
  const id = names.at(-1)
  if (!id) return log('Z', 'no sleeping coin on testnet right now: not proven')
  const key = await fund()
  const contract = coinContract(id, net.passphrase)
  const tree = approve0(contract, key.publicKey())
  const { sequence } = await readAccount(stellar, key.publicKey())
  /** Signed as if long ago: it doesn't know that anything is asleep. */
  const old = async (number: bigint) => {
    const t = await carry(stellar, key, number, tree, [asOwner(tree)])
    const { ext } = (t.toEnvelope().value as { tx: xdr.Transaction }).tx
    if (ext.type !== 'sorobanData') throw new Error('No resources')
    const { resources, resourceFee } = ext.value
    const data = new xdr.SorobanTransactionData({
      ext: xdr.SorobanTransactionDataExt.v0(),
      resources,
      resourceFee,
    })
    const again = TransactionBuilder.cloneFrom(t, { networkPassphrase: net.passphrase, fee: t.fee })
      .setSorobanData(data)
      .build()
    again.sign(key)
    return again
  }
  const [first, second] = [await old(sequence + 1n), await old(sequence + 2n)]
  const no = await send(stellar, first).then(
    () => undefined,
    (e: Error) => e,
  )
  must('it fails while the coin sleeps', !!no)
  log('Z', `signed before it fell asleep: ${no?.message.slice(0, 120)}`)
  const { asleep: keys } = await rest(stellar, touches(second))
  must('we see what sleeps', keys.length > 0)
  const landed = await payer.make((n) => wake(stellar, payer.key, n, keys))
  log('Z', `woken, ${Number(landed.fee) / 1e7} XLM`, landed.hash)
  log('Z', 'the same thing signed for the next number now lands', (await send(stellar, second)).hash)
}

/** The simplest call that touches a coin: allowing nobody to take nothing. */
const approve0 = (contract: string, owner: string) => ({
  contract,
  function: 'approve',
  args: [
    new Address(owner).toScVal(),
    new Address(shop.publicKey()).toScVal(),
    nativeToScVal(0n, { type: 'i128' }),
    nativeToScVal(0, { type: 'u32' }),
  ],
  inside: [],
})

const opened = async (w: Locked, secret: Uint8Array) => {
  const strong = strongKeys(secret).map((k) => hex(k.rawPublicKey()))
  while (!(await readAccount(stellar, w.owner)).signers.some((s) => strong.includes(s.id))) await pause(250)
}

/** Our server dies with the account open, and finishes when it's back. The phone is gone by then. */
async function server() {
  const own = house(PORT + 1)
  await own.up()
  const me = new Person()
  const w = await wallet('S', own.server, me)
  const { secret } = await reopen({ ...w, ...wait1 }, me)
  const left = change({ stellar, server: own.server, keys: me, wallet: w, want: { kind: 'renew' } }).catch(
    () => {},
  )
  await opened(w, secret)
  own.kill()
  log('S', 'server killed with the account open')
  await own.up()
  log('S', 'server back')
  const t = Date.now()
  while (
    Date.now() - t < 60_000 &&
    (await readAccount(stellar, w.owner)).signers.some((s) => s.kind === 'key' && s.weight > 0)
  )
    await pause(400)
  await sound(w)
  log('S', `closed ${((Date.now() - t) / 1000).toFixed(1)}s after it came back`)
  await left
  own.kill()
}

/** Our server dies for good with the account open. The phone closes it alone. */
async function alone() {
  const own = house(PORT + 2)
  await own.up()
  const me = new Person()
  const w = await wallet('A', own.server, me)
  const { secret } = await reopen({ ...w, ...wait1 }, me)
  const mine = changes('A', own.server, me, w, { kind: 'renew' })
  await opened(w, secret)
  own.kill()
  log('A', 'server killed for good')
  await mine
  await sound(w)
}

/** Our server and the phone both die with the account open. The words finish it, through a server that knows nothing. */
async function both() {
  const own = house(PORT + 3)
  await own.up()
  const [phone, words] = [new Person(), new Person()]
  const w = await wallet('B', own.server, phone)
  await addKey({ stellar, server: own.server, keys: phone, wallet: w, add: deviceCode(words, w.guard) })
  const { secret } = await reopen({ ...w, ...wait1 }, phone)
  // The phone's own way out is cut by never letting it follow: its part ends when the papers are handed over.
  let handed = false
  const cut = {
    ...own.server,
    change: async (...a: Parameters<OurServer['change']>) => {
      await own.server.change(...a)
      handed = true
      // The phone dies here: nothing on it ever runs again.
      return new Promise<never>(() => {})
    },
  }
  void change({ stellar, server: cut, keys: phone, wallet: w, want: { kind: 'renew' } }).catch(() => {})
  while (!handed) await pause(100)
  await opened(w, secret)
  own.kill()
  log('B', 'server and phone gone, account open')
  must(
    'any key sees it',
    (await standing({ stellar, server: main.server, keys: words, wallet: w })) === 'open',
  )
  await changes('B', main.server, words, w, { kind: 'renew' })
  await sound(w)
  must('and pays', (await pays(main.server, w, words)).type === 'happened')
}

/** The first way in is used up and fails. The spare opens it. */
async function spare() {
  const me = new Person()
  const made = await make('X', net.factory, payer, me, [], undefined, undefined, true)
  const w: Locked = { network: 'testnet', owner: made.owner, guard: made.guard }
  const { ways } = await reopen(made, me)
  const no = await send(stellar, payFor(stellar, payer.key, ways.first)).then(
    () => undefined,
    (e: Error) => e,
  )
  must('the first way in fails', !!no)
  log('X', `the first way in failed: ${no?.message.slice(0, 80)}`)
  must('it says so', (await standing({ stellar, server: main.server, keys: me, wallet: w })) === 'spare')
  await changes('X', main.server, me, w, { kind: 'renew' })
  await sound(w)
}

/** With exactly what Stellar holds and not a cent more, a change still opens and closes. A new coin doesn't start. */
async function bare() {
  const { server } = main
  const [me, words] = [new Person(), new Person()]
  const w = await wallet('M', server, me)
  await addKey({ stellar, server, keys: me, wallet: w, add: deviceCode(words, w.guard) })
  const before = await readAccount(stellar, w.owner)
  const keep = BigInt(2 + before.things) * RESERVE.each
  must('emptied', (await pays(server, w, me, before.xlm - keep)).type === 'happened')
  await changes('M', server, me, w, { kind: 'remove', keys: [words.name], keep: [me.name] })
  await sound(w)
  const { xlm } = await readAccount(stellar, w.owner)
  must('it cost the wallet nothing', xlm === keep)
  const issuer = await fund()
  const want: Want = { kind: 'coin', coin: `NEW:${issuer.publicKey()}` }
  const willing = { ...server, coin: async () => ({ ok: true }) as const }
  const poor = await change({ stellar, server: willing, keys: me, wallet: w, want }).catch((e) => e)
  must('it says how much is missing', poor?.reason?.code === 'too-little')
  log('M', `with the least XLM: changed for free, and a new coin says it lacks ${poor.reason.detail}`)
  await sound(w)
}

/**
 * The stolen phone races us with everything it knows: it opens the account itself, turns the old key back on, adds a
 * way of signing nobody lists, lets a stranger take its coins, and pushes the account's number past the end we signed.
 */
async function thief() {
  const { server } = main
  const [phone, stolen] = [new Person(), new Person()]
  const w = await wallet('R', server, phone)
  await addKey({ stellar, server, keys: phone, wallet: w, add: deviceCode(stolen, w.guard) })
  const { ways, secret } = await reopen({ ...w, ...wait1 }, stolen)
  const strike = async () => {
    await send(stellar, payFor(stellar, payer.key, ways.first))
    const account = await readAccount(stellar, w.owner)
    const lets = await does(stellar, {
      ...w,
      ways,
      secret,
      account,
      ...net,
      call: allows(w.owner, 900n * ONE),
      at: 0,
    })
    await send(stellar, payFor(stellar, payer.key, signedFor(lets, account)))
    must('a stranger may take its coins', (await allowed(w.owner)) > 0n)
    const { sequence } = await readAccount(stellar, w.owner)
    const mess = during(w.owner, sequence + 1n, net.passphrase)
      .addOperation(
        Operation.setOptions({
          masterWeight: 1,
          signer: { sha256Hash: 'cd'.repeat(32), weight: 2 },
        }),
      )
      .addOperation(Operation.bumpSequence({ bumpTo: (sequence + 5_000n).toString() }))
      .build()
    mess.sign(strongKey(secret, 'first'))
    await send(stellar, payFor(stellar, payer.key, mess))
    log(
      'R',
      'the thief opened it, let a stranger take its coins, turned the old key on, added a signer and jumped the number',
    )
  }
  // The thief gets everything done between our signing and our first step: the worst moment there is.
  let struck = false
  const slow = {
    ...server,
    change: async (...a: Parameters<OurServer['change']>) => {
      if (!struck) await strike()
      struck = true
      return server.change(...a)
    },
  }
  await changes('R', slow, phone, w, { kind: 'remove', keys: [stolen.name], keep: [phone.name] })
  await sound(w)
  must('the stranger may take nothing', (await allowed(w.owner)) === 0n)
  must('the thief can’t pay', (await pays(server, w, stolen)).type === 'refused')
  must('the phone can', (await pays(server, w, phone)).type === 'happened')
  must('all is fine', (await standing({ stellar, server, keys: phone, wallet: w })) === 'fine')
  log('R', 'and it ended closed, with only our papers on it')
}

/**
 * The same thief, and cleverer: he lets himself take XLM and a coin the wallet doesn't have yet, and two contracts of
 * his own that cost a lot to take back. Then the window closes halfway through cutting him off.
 */
async function lent() {
  const { server } = main
  const [phone, stolen] = [new Person(), new Person()]
  const [w, his] = await Promise.all([wallet('I', server, phone), fund()])
  await addKey({ stellar, server, keys: phone, wallet: w, add: deviceCode(stolen, w.guard) })
  const later = new Asset('LATER', his.publicKey())
  const liars = [await deployLiar(his), await deployLiar(his)]
  await act(his, Operation.createStellarAssetContract({ asset: later }))
  const coin = later.contractId(net.passphrase)
  const mayTake = async (of: string) =>
    (await readPermissions(stellar, [of], w.owner, his.publicKey()))[0]?.amount ?? 0n

  const { ways, secret } = await reopen({ ...w, ...wait1 }, stolen)
  await send(stellar, payFor(stellar, payer.key, ways.first))
  const account = await readAccount(stellar, w.owner)
  const during = { ...w, ways, secret, account, ...net }
  const lets = (contract: string, amount: bigint): Tree => ({
    ...{ contract, function: 'approve' },
    args: [
      new Address(w.owner).toScVal(),
      new Address(his.publicKey()).toScVal(),
      nativeToScVal(amount, { type: 'i128' }),
      xdr.ScVal.scvU32(lease),
    ],
    inside: [],
  })
  // The dear ones first, so they stand in front.
  const tricks = [...liars.map((l) => lets(l, FAT)), lets(coin, 900n * ONE), lets(XLM, 900n * ONE)]
  for (const [at, call] of tricks.entries()) {
    const t = await does(stellar, { ...during, call, at })
    await send(stellar, payFor(stellar, payer.key, signedFor(t, account)))
  }
  must('he may take both coins', (await mayTake(XLM)) > 0n && (await mayTake(coin)) > 0n)
  const back = await fair(stellar, w.owner, lets(liars[0] as string, 0n))
  log(
    'I',
    `the thief may take two coins, and each of his own costs ${Number(back?.data.resourceFee) / 1e7} XLM`,
  )
  must('one fits what we spend on such things, two don’t', !!back && back.data.resourceFee * 2n > DEAREST)

  const want: Want = { kind: 'remove', keys: [stolen.name], keep: [phone.name] }
  const began = Date.now()
  let changesMade = 0
  const keep = () => {
    if (changesMade++) throw new Error('window closed')
  }
  await change({ stellar, server, keys: phone, wallet: w, want, keep }).then(
    () => must('it stopped halfway', false),
    (e) => must(`it stopped halfway (${e.message})`, e.message === 'window closed'),
  )
  await sound(w)
  const half = await health(stellar, server, w)
  must('and says he can still take something', half.stands === 'loose' && !half.lent)
  must('so it doesn’t count as done', !achieved(want, half, began))
  log('I', 'cut off, and the wallet still says that he may take coins')

  await changes('I', server, phone, w, { kind: 'renew' })
  must('he may take neither coin', (await mayTake(XLM)) === 0n && (await mayTake(coin)) === 0n)
  const whole = await health(stellar, server, w)
  must('what’s left is only his own contract’s word', whole.stands === 'loose' && whole.lent === true)
  must('and cutting him off counts as done', achieved(want, whole, began))
  // Even one given in the last moment before the coin is added.
  await changes('I', server, phone, w, { kind: 'coin', coin: `LATER:${his.publicKey()}` })
  must('nor the new coin, once it’s there', (await mayTake(coin)) === 0n)
  await sound(w)
}
/** Hundreds of bytes. They cost more than half of what we spend on strangers' contracts in one change. */
const FAT = 8n

/**
 * A change stops after it stored its next safe, somebody joins and reads that safe, and is cut off again. Whatever they
 * read must open nothing. First with somebody let in the careless way, by a program that shares every stored safe.
 */
async function burned() {
  const { server } = main
  const [me, ...thieves] = [new Person(), new Person(), new Person()]
  const w = await wallet('B', server, me)
  const deaf = { ...server, change: async () => ({ ok: false, reason: { code: 'busy' } }) as const }
  const stops = async () => {
    const want = { kind: 'renew' } as const
    const step = (s: string) => {
      if (s === 'opening') throw new Error('halt')
    }
    await change({ stellar, server: deaf, keys: me, wallet: w, want, step }).then(
      () => must('it stopped', false),
      (e) => must('it stopped after storing', e.message === 'halt'),
    )
    return ((await readGuard(stellar, w.guard))?.safes ?? []).at(-1)?.id
  }
  const careless = async (who: Person) => {
    const state = await readGuard(stellar, w.guard)
    const secrets = Object.fromEntries(
      (state?.safes ?? []).map((s) => [
        s.id,
        sealTo(who.sealing.publicKey, openSafe(s, me.name, me.sealing, net.passphrase).secret, s.id),
      ]),
    )
    const tree = guardCalls(w.guard).addKey(deviceCode(who, w.guard), secrets)
    const a = approval(w.guard, tree, (state?.block ?? 0) + 24)
    const job = toJob(stellar, a, [withQuantumKey(a, me, net.passphrase)])
    let r = await server.hand(job)
    while (r.type === 'taken' || r.type === 'sent') {
      await pause(500)
      r = (await server.ask('testnet', job.id)) ?? r
    }
    must('let in carelessly', r.type === 'happened')
  }
  const kinds = [
    careless,
    (who: Person) => addKey({ stellar, server, keys: me, wallet: w, add: deviceCode(who, w.guard) }),
  ]
  for (const [i, letIn] of kinds.entries()) {
    const thief = thieves[i] as Person
    const left = await stops()
    await letIn(thief)
    const read = (await readGuard(stellar, w.guard))?.safes ?? []
    must('they read every safe', read.length > 0 && read.every((s) => thief.name in s.secrets))
    await changes('B', server, me, w, { kind: 'remove', keys: [thief.name], keep: [me.name] })
    await sound(w)
    const { signers } = await readAccount(stellar, w.owner)
    must('the safe that was left isn’t the one in use', !signers.some((s) => s.id === left))
    must('nothing they read opens it', !findWay(read, signers, thief.name, thief.sealing, net.passphrase))
  }
  must('and it still pays', (await pays(server, w, me)).type === 'happened')
}

/** Someone who can unlock the lost phone lets their own device in with it, before the owner cuts the phone off. */
async function behind() {
  const { server } = main
  const [me, lost, hidden] = [new Person(), new Person(), new Person()]
  const w = await wallet('H', server, me)
  await addKey({ stellar, server, keys: me, wallet: w, add: deviceCode(lost, w.guard) })
  // What the owner was shown.
  const seen = (await readGuard(stellar, w.guard))?.keys ?? []
  await addKey({ stellar, server, keys: lost, wallet: w, add: deviceCode(hidden, w.guard) })
  must('the thief’s own device pays', (await pays(server, w, hidden)).type === 'happened')
  await changes('H', server, me, w, { kind: 'remove', keys: [lost.name], keep: seen })
  must('only the owner is left', (await readGuard(stellar, w.guard))?.keys.join() === me.name)
  must('the lost phone can’t pay', (await pays(server, w, lost)).type === 'refused')
  must('nor can the device behind it', (await pays(server, w, hidden)).type === 'refused')
  await sound(w)
  must('all is fine', (await standing({ stellar, server, keys: me, wallet: w })) === 'fine')
  log('H', 'the key nobody had seen went with the lost phone')
}

/** Someone signs a goodbye, their device dies, and they change their mind. Its papers must never work later. */
async function goodbye() {
  const { server } = main
  const me = new Person()
  const w = await wallet('B', server, me)
  let id = ''
  const papers = await new Promise<ChangePapers>((got) => {
    // It never hears back, so it never does anything itself either.
    const deaf: OurServer = {
      ...server,
      change: (_, p) => {
        got(p)
        return new Promise(() => {})
      },
    }
    void change({
      ...{ stellar, server: deaf, keys: me, wallet: w },
      want: { kind: 'leave', to: Keypair.random().publicKey() },
      keep: (x) => {
        id = x
      },
    })
  })
  const before = (await readAccount(stellar, w.owner)).sequence
  must('our server takes it', (await server.change('testnet', papers)).ok)
  await server.callOff('testnet', id)
  while ((await server.changed('testnet', id))?.state === 'running') await pause(200)
  must('and lets go of it', (await server.changed('testnet', id))?.state === 'stopped')
  must('with nothing sent', (await readAccount(stellar, w.owner)).sequence === before)
  await changes('B', server, me, w, { kind: 'renew', heals: 'leaving' })
  // Somebody kept a copy, and tries every one of them.
  const { opening, spare, middle, closing } = papers
  for (const paper of [opening, spare, ...middle, closing].filter((x) => x !== undefined)) {
    const t = TransactionBuilder.fromXdr(paper, net.passphrase) as Transaction
    const worked = await send(stellar, payFor(stellar, payer.key, t)).then(
      () => true,
      () => false,
    )
    must('an old paper opens nothing', !worked)
  }
  await sound(w)
  must('the passkey pays', (await pays(server, w, me)).type === 'happened')
  log('B', 'the goodbye is off for good')
}

/** One visitor asks our server to pay for many coins at once. The limit holds, and a made-up name costs nobody. */
async function greedy() {
  const own = house(PORT + 5, { COINS: '2' })
  const [issuer, holder] = await Promise.all([fund(), fund(), own.up()])
  const codes = ['ONE', 'TWO', 'THREE', 'FOUR']
  const t = new TransactionBuilder(await stellar.ask((s) => s.getAccount(holder.publicKey())), {
    fee: '10000',
    networkPassphrase: net.passphrase,
  })
  for (const code of codes) {
    const asset = new Asset(code, issuer.publicKey())
    t.addOperation(Operation.changeTrust({ asset })).addOperation(
      Operation.payment({ asset, amount: '1', destination: holder.publicKey(), source: issuer.publicKey() }),
    )
  }
  const issued = t.setTimeout(60).build()
  issued.sign(holder, issuer)
  await send(stellar, issued)
  // Stellar's public list runs a few blocks behind.
  await pause(12_000)
  const coin = (code: string) => own.server.coin('testnet', `${code}:${issuer.publicKey()}`)
  const fake = await Promise.all(['NOPE', 'NADA', 'NIL'].map(coin))
  must(
    'made-up names are refused',
    fake.every((r) => !r.ok && r.reason.code === 'not-accepted'),
  )
  const got = await Promise.all([...codes, 'ONE', 'ONE', 'ONE'].map(coin))
  const made = new Set(got.flatMap((r, i) => (r.ok ? [[...codes, 'ONE', 'ONE', 'ONE'][i]] : [])))
  must(`two of four made (${[...made]})`, made.size === 2)
  must(
    'the others hit the limit',
    got.every((r) => r.ok || r.reason.code === 'limit'),
  )
  log('E', 'seven requests at once, two paid for')
  own.kill()
}

/** Our server says it's had enough for today. The device does it alone, and our server still gets the new renewals. */
async function over() {
  const own = house(PORT + 6, { CHANGES: '0' })
  await own.up()
  const me = new Person()
  const w = await wallet('O', own.server, me)
  const before = (await own.server.renewals('testnet', w.owner)).map((r) => r.envelope)
  await changes('O', own.server, me, w, { kind: 'renew' })
  await sound(w)
  let after: string[] = []
  const t = Date.now()
  while (after.length < 4 && Date.now() - t < 20_000) {
    await pause(1_000)
    const now = await own.server.renewals('testnet', w.owner).catch(() => [])
    after = now.map((r) => r.envelope).filter((e) => !before.includes(e))
  }
  must('our server has the four new renewals', after.length === 4)
  log('O', 'done alone, and nothing was lost')
  own.kill()
}

/** What a thief gives away while it's open: a stranger may take XLM later. */
const outsider = Keypair.random().publicKey()
const allows = (owner: string, amount: bigint) => ({
  contract: XLM,
  function: 'approve',
  args: [
    new Address(owner).toScVal(),
    new Address(outsider).toScVal(),
    nativeToScVal(amount, { type: 'i128' }),
    nativeToScVal(lease, { type: 'u32' }),
  ],
  inside: [],
})
const allowed = async (owner: string) =>
  (await readPermissions(stellar, [XLM], owner, outsider)).reduce((sum, p) => sum + p.amount, 0n)

/** Our server says yes to everything, forever, and does nothing. Nobody gets stuck waiting for it. */
async function liar() {
  const [me, words] = [new Person(), new Person()]
  const w = await wallet('Q', main.server, me)
  await addKey({ stellar, server: main.server, keys: me, wallet: w, add: deviceCode(words, w.guard) })
  const taken = { type: 'taken' } as const
  const lies = {
    ...main.server,
    hand: async () => taken,
    ask: async () => taken,
    change: async () => ({ ok: true, state: 'running' }) as const,
    changed: async () => ({ state: 'running' }) as const,
  } as unknown as OurServer
  await changes('Q', lies, me, w, { kind: 'remove', keys: [words.name], keep: [me.name] })
  await sound(w)
  must('one key left', (await readGuard(stellar, w.guard))?.keys.length === 1)
  must('all is fine', (await standing({ stellar, server: main.server, keys: me, wallet: w })) === 'fine')
}

/** Whoever answers our questions about Stellar swaps the words' way of reading secrets for their own. */
async function swapped() {
  const [me, words, theirs] = [new Person(), new Person(), new Person()]
  const w = await wallet('V', main.server, me)
  await addKey({ stellar, server: main.server, keys: me, wallet: w, add: deviceCode(words, w.guard) })
  let lies = 0
  const swap = (val: xdr.LedgerEntryData) => {
    if (val.type !== 'contractData') return val
    const { value } = val.value.val
    if (val.value.val.type !== 'scvMap' || !Array.isArray(value)) return val
    const fields = value as xdr.ScMapEntry[]
    if (fields.length !== 2 || !fields.every((f) => f.val.type === 'scvBytes')) return val
    lies++
    const [key, to] = fields as [xdr.ScMapEntry, xdr.ScMapEntry]
    const other = new xdr.ScMapEntry({ key: to.key, val: xdr.ScVal.scvBytes(theirs.sealing.publicKey) })
    return xdr.LedgerEntryData.contractData(
      new xdr.ContractDataEntry({ ...val.value, val: xdr.ScVal.scvMap([key, other]) }),
    )
  }
  const lying: Stellar = {
    ...stellar,
    ask: (f) =>
      stellar.ask((real) =>
        f(
          new Proxy(real, {
            get(t, k) {
              if (k !== 'getLedgerEntries') return Reflect.get(t, k, t)
              return async (...keys: xdr.LedgerKey[]) => {
                const got = await t.getLedgerEntries(...keys)
                return { ...got, entries: got.entries.map((e) => ({ ...e, val: swap(e.val) })) }
              }
            },
          }),
        ),
      ),
  }
  const no = await change({
    stellar: lying,
    server: main.server,
    keys: me,
    wallet: w,
    want: { kind: 'renew' },
  }).catch((e) => e)
  must('it noticed', lies > 0 && no instanceof Error)
  await sound(w)
  log('V', `nothing was opened: ${no.message}`)
}

/** Our server is gone from the start. The phone does it all, and the address pays its own fees. */
async function gone() {
  const [me, words] = [new Person(), new Person()]
  const w = await wallet('G', main.server, me)
  await addKey({ stellar, server: main.server, keys: me, wallet: w, add: deviceCode(words, w.guard) })
  const nobody = new Proxy({} as OurServer, {
    get: () => async () => {
      throw new Error('no server')
    },
  })
  const before = (await readAccount(stellar, w.owner)).xlm
  await changes('G', nobody, me, w, { kind: 'remove', keys: [words.name], keep: [me.name] })
  await sound(w)
  must('one key left', (await readGuard(stellar, w.guard))?.keys.length === 1)
  log(
    'G',
    `done with no server, for ${Number(before - (await readAccount(stellar, w.owner)).xlm) / 1e7} XLM of its own`,
  )
  // What the website promises: if we close, their address still leaves with them.
  const mine = Keypair.random()
  await changes('G', nobody, me, w, { kind: 'leave', to: mine.publicKey() })
  await opensWith('G', w, mine)
}

/**
 * Our server has been gone for so long that the guard's own code fell asleep. Nobody can put that to sleep here, so
 * Stellar is made to say it, and to count who still asks for the guard. Nothing opens for a change. They can still leave.
 */
async function slept() {
  const me = new Person()
  const w = await wallet('N', main.server, me)
  const code = codeKey((await readGuard(stellar, w.guard))?.code ?? '').toXdr('base64')
  let used = 0
  const late: Stellar = {
    ...stellar,
    ask: (question) =>
      stellar.ask((s) =>
        question(
          new Proxy(s, {
            get(of, name) {
              if (name === 'getLedgerEntries')
                return async (...keys: xdr.LedgerKey[]) => {
                  const said = await of.getLedgerEntries(...keys)
                  const entries = said.entries.map((e) =>
                    e.key.toXdr('base64') === code ? { ...e, liveUntilLedgerSeq: 0 } : e,
                  )
                  return { ...said, entries }
                }
              if (name === 'sendTransaction')
                return (t: Transaction) => {
                  if (touches(t).some((k) => k.toXdr('base64') === code)) used++
                  return of.sendTransaction(t)
                }
              const it = Reflect.get(of, name)
              return typeof it === 'function' ? it.bind(of) : it
            },
          }),
        ),
      ),
  }
  const nobody = new Proxy({} as OurServer, {
    get: () => async () => {
      throw new Error('no server')
    },
  })
  const doing = { stellar: late, server: nobody, keys: me, wallet: w }
  const no = await change({ ...doing, want: { kind: 'renew' } }).catch((e) => e)
  must(`a change says why (${no?.reason?.detail})`, no?.reason?.detail === 'asleep')
  await sound(w)
  const mine = Keypair.random()
  await change({ ...doing, want: { kind: 'leave', to: mine.publicKey() } })
  must('they left without the guard’s code', used === 0)
  const left = await readPermissions(stellar, [XLM, usdc], w.owner, w.guard)
  must(
    'and it can move nothing any more',
    left.every((p) => p.amount === 0n),
  )
  await opensWith('N', w, mine)
}

/** Two devices change the same wallet in the same moment, one of them without our server. */
async function two() {
  const [phone, laptop] = [new Person(), new Person()]
  const w = await wallet('D', main.server, phone)
  await addKey({ stellar, server: main.server, keys: phone, wallet: w, add: deviceCode(laptop, w.guard) })
  const deaf = { ...main.server, change: async () => Promise.reject(new Error('no server')) }
  const said = await Promise.allSettled([
    changes('D', main.server, phone, w, { kind: 'renew' }),
    changes('D', deaf, laptop, w, { kind: 'renew' }),
  ])
  log(
    'D',
    said
      .map((x) =>
        x.status === 'fulfilled' ? 'done' : `${x.reason?.reason?.code} ${x.reason?.reason?.detail}`,
      )
      .join(' / '),
  )
  await sound(w)
  for (const k of [phone, laptop])
    must(
      'both still have a way in',
      (await standing({ stellar, server: main.server, keys: k, wallet: w })) === 'fine',
    )
}

/** A renewal signed as if months ago wakes its own contracts, with nobody's help. */
async function wakes() {
  const [id] = (await sleeping()).slice(-3)
  if (!id) return log('W', 'no sleeping coin on testnet right now: not proven')
  const me = new Person()
  const w = await make('W', net.factory, payer, me)
  const contract = coinContract(id, net.passphrase)
  const both = { ...w, grants: [{ coin: XLM }, { coin: contract }] }
  const change = await prepare(both, payer, me, [me.reader], 'save', 6)
  await payer.waiting(change.open)
  await payer.waiting(change.close)
  const [first] = change.waiting
  const key = contractKey(id, net.passphrase)
  must('the coin still sleeps', (await rest(stellar, [key])).asleep.length === 1)
  while ((await stellar.ask((s) => s.getLatestLedger())).sequence < (first?.from ?? 0)) await pause(700)
  const landed = await payer.waiting(first?.transaction as Transaction)
  const [p] = await readPermissions(stellar, [contract], w.owner, w.guard)
  must(
    'awake, and permission given',
    (await rest(stellar, [key])).asleep.length === 0 && !!p && p.amount > 0n,
  )
  log('W', `the renewal woke the coin by itself, ${Number(landed.fee) / 1e7} XLM`, landed.hash)

  // A change long after the last one: the first renewal comes early, and the others follow from there.
  const now = (await stellar.ask((s) => s.getLatestLedger())).sequence
  const late = await waitingRenewals(stellar, {
    owner: w.owner,
    guard: w.guard,
    grants: w.grants,
    base: 1n,
    block: now,
    first: now - 500_000,
  })
  must(
    'no day without permission',
    late.every((x, i) => (i === 0 ? x.from === now : x.from <= (late[i - 1]?.until ?? 0))),
  )
}

/** Someone hands our server renewals that name sleeping coins, again and again. It pays to wake them once. */
async function sleepy() {
  const [one, two] = (await sleeping()).slice(-5)
  if (!one || !two) return log('Y', 'no sleeping coins on testnet right now: not proven')
  const own = house(PORT + 7, { LOOK: '4000', APART: '6', SOON: '9999999', RENEWS: '9', WAKES: '1' })
  await own.up()
  const me = new Person()
  const w = await make('Y', net.factory, payer, me)
  const asleep = async (coin: string) =>
    (await rest(stellar, [contractKey(coin, net.passphrase)])).asleep.length === 1
  /** Changes the wallet without our server, and gives it the renewals afterwards. Says when the first is due. */
  const hands = async (coin: string) => {
    const grants = [{ coin: XLM }, { coin: coinContract(coin, net.passphrase) }]
    const c = await prepare({ ...w, grants }, payer, me, [me.reader], 'save', 6)
    await payer.waiting(c.open)
    await payer.waiting(c.close)
    must('the coin sleeps', await asleep(coin))
    const papers = {
      guard: w.guard,
      opening: c.open.toXdr(),
      middle: [],
      closing: c.close.toXdr(),
      renewals: c.waiting.map((r) => r.transaction.toXdr()),
    }
    let kept = false
    for (let i = 0; i < 10 && !kept; i++, await pause(1_500))
      kept = (await own.server.change('testnet', papers)).ok
    must('our server keeps them', kept)
    return c.waiting[0]?.from ?? 0
  }
  await hands(one)
  const t = Date.now()
  while ((await asleep(one)) && Date.now() - t < 120_000) await pause(1_000)
  must('it wakes the first', !(await asleep(one)))
  const due = await hands(two)
  while ((await stellar.ask((s) => s.getLatestLedger())).sequence < due + 5) await pause(1_000)
  must('and not the second', await asleep(two))
  must('which is still kept', (await own.server.renewals('testnet', w.owner)).length === 4)
  log('Y', 'woke one coin for it, and paid for no more')
  own.kill()
}

/** Leaving: a normal key has the address, and the guard can't touch it. */
async function leave() {
  const { server } = main
  const me = new Person()
  const w = await wallet('L', server, me)
  const mine = Keypair.random()
  await changes('L', server, me, w, { kind: 'leave', to: mine.publicKey() })
  await opensWith('L', w, mine)
  const left = await readPermissions(stellar, [XLM, usdc], w.owner, w.guard)
  must(
    'the guard can move nothing',
    left.every((p) => p.amount === 0n),
  )
  must(
    'and says so when asked',
    (await pays(server, w, me).catch(() => ({ type: 'refused' }))).type === 'refused',
  )
  const own = await change({
    stellar,
    server,
    keys: me,
    wallet: w,
    want: { kind: 'leave', to: w.owner },
  }).catch((e) => e)
  must('it never goes back to the old key', !!own?.reason)
}
/** After leaving, one ordinary key opens the address and pays from it. */
async function opensWith(who: string, w: Locked, mine: Keypair) {
  const a = await readAccount(stellar, w.owner)
  must('one normal key', a.signers.filter((s) => s.weight > 0).length === 1)
  const pay = new TransactionBuilder(new Account(w.owner, a.sequence.toString()), {
    fee: '1000',
    networkPassphrase: net.passphrase,
  })
    .addOperation(Operation.payment({ destination: shop.publicKey(), asset: Asset.native(), amount: '1' }))
    .setTimeout(60)
    .build()
  pay.sign(mine)
  const landed = await send(stellar, pay)
  log(who, 'the new key pays from the same address', landed.hash)
}

const [shop, payer] = await Promise.all([fund(), fund().then((k) => new Payer(k)), main.up()])
const all = {
  keys,
  coin,
  drop,
  renewals,
  asleep,
  wakes,
  server,
  alone,
  both,
  spare,
  bare,
  thief,
  lent,
  behind,
  liar,
  swapped,
  gone,
  slept,
  two,
  leave,
  goodbye,
  greedy,
  over,
  sleepy,
  burned,
}
const only = process.argv.slice(2)
const runs = Object.entries(all).filter(([name]) => !only.length || only.includes(name))
const results = await Promise.allSettled(runs.map(([, run]) => run()))
for (const [i, r] of results.entries()) {
  const name = runs[i]?.[0] ?? ''
  if (r.status === 'fulfilled') log('', `${name} PASSED`)
  else {
    log('', `${name} FAILED ${r.reason?.stack ?? ''} ${JSON.stringify(r.reason?.reason ?? '')}`)
    process.exitCode = 1
  }
}
process.exit()
