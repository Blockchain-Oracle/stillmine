/**
 * Opens a locked wallet for another site on Stellar's test network, signs what the site asks, and checks that it's
 * closed again whatever happens. `pnpm prove:sites`, or some of: day, time, crash, gone, never,
 * refuses, other, coin, lost
 */
import {
  Account,
  Address,
  Asset,
  type Keypair,
  nativeToScVal,
  Operation,
  rpc,
  Transaction,
  TransactionBuilder,
} from '@stellar/stellar-sdk'
import * as chain from '../src/chain/index.ts'
import { asOwner, readAccount, send } from '../src/chain/index.ts'
import { change, closeNow, health, type Locked, openFor, type Visit, visitKey } from '../src/change/index.ts'
import { PAPERS, USDC } from '../src/config/index.ts'
import { begin, finish, protectedNow } from '../src/make/index.ts'
import type { OurServer, SiteAsk } from '../src/server/index.ts'
import { follow, giveYes, lookAt, SiteStop } from '../src/sites/index.ts'
import type { Kept, State } from '../src/wallet/index.ts'
import { onSites } from '../src/wallet/sites.ts'
import { alone } from '../src/wallet/turn.ts'
import { house } from './house.ts'
import { fund, log, must, net, Person, refused, stellar, XLM } from './kit.ts'

const PORT = Number(process.env.PORT ?? 8812)
const main = house(PORT)
const pause = (ms: number) => new Promise((d) => setTimeout(d, ms))

async function wallet(who: string, server: OurServer, me: Person): Promise<Locked> {
  const making = begin(stellar, me, Date.now())
  await finish({ stellar, server, keys: me, making })
  must('protected', await protectedNow(stellar, making.owner, making.guard))
  log(who, 'wallet made', making.owner)
  return { network: 'testnet', owner: making.owner, guard: making.guard }
}

async function opens(who: string, server: OurServer, keys: Person, w: Locked): Promise<Visit> {
  const t = Date.now()
  const seen: string[] = []
  const v = await openFor({
    ...{ stellar, server, keys, wallet: w },
    step: (s) => seen.at(-1)?.startsWith(s) || seen.push(`${s} ${((Date.now() - t) / 1000).toFixed(1)}s`),
  })
  log(who, `open: ${seen.join(', ')}`)
  return v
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
async function closes(who: string, w: Locked, what: string, within = 60_000) {
  const t = Date.now()
  while ((await readAccount(stellar, w.owner)).signers.some((s) => s.kind === 'key' && s.weight > 0)) {
    must(`closed within ${within / 1000}s: ${what}`, Date.now() - t < within)
    await pause(500)
  }
  await sound(w)
  log(who, `closed after ${((Date.now() - t) / 1000).toFixed(1)}s: ${what}`)
}

/** What a site does: it takes the address's number, builds something, and asks for a signature. */
async function asks(owner: string, operations: ReturnType<typeof Operation.payment>[], seconds = 120) {
  const { sequence } = await readAccount(stellar, owner)
  const t = new TransactionBuilder(new Account(owner, sequence.toString()), {
    fee: '10000',
    networkPassphrase: net.passphrase,
  }).setTimeout(seconds)
  for (const o of operations) t.addOperation(o)
  return t.build()
}
const whole = async (t: Transaction) => {
  const dry = await stellar.ask((s) => s.simulateTransaction(t))
  if (rpc.Api.isSimulationError(dry)) throw new Error(dry.error)
  return rpc.assembleTransaction(t, dry).build()
}
const call3 = (from: string, units: bigint) => [
  new Address(from).toScVal(),
  new Address(shop).toScVal(),
  nativeToScVal(units, { type: 'i128' }),
]
const pays = (to: string, amount = '1') =>
  Operation.payment({ destination: to, asset: Asset.native(), amount })

/** One whole visit: three things the site asks, three it must never get, and a paper kept back for later. */
async function day() {
  const { server } = main
  const me = new Person()
  const w = await wallet('D', server, me)
  const place = { owner: w.owner, guard: w.guard }
  // Asked while the address was still closed, so its number is an old one by the time it's signed.
  const early = await asks(w.owner, [pays(shop)], 30)
  const first = await lookAt(stellar, early.toXdr(), place)
  must('it says what leaves', first.leaves[0]?.units === 10_000_000n && first.leaves[0].to === shop)
  const visit = await opens('D', server, me, w)
  must('health calls it a visit', (await health(stellar, server, w)).visit === true)
  // Our server can be a block behind this device.
  let left = 0
  for (let i = 0; i < 10 && !left; i++, await pause(1_000))
    left = (await server.changed('testnet', visit.id))?.left ?? 0
  must(`about ten minutes left (${Math.round(left / 1000)}s)`, left > 540_000 && left <= 630_000)

  const key = await visitKey({ stellar, server, keys: me, wallet: w })
  if (!key) throw new Error('No key')
  const lands = async (what: string, envelope: string) => {
    const given = await giveYes(stellar, await lookAt(stellar, envelope, place), w.owner, key)
    // The site is the one that sends it.
    const t = new Transaction(given.envelope, net.passphrase)
    const sent = await stellar.ask((s) => s.sendTransaction(t))
    must(`the site could send it (${sent.status})`, sent.status === 'PENDING')
    must('and it landed', (await follow(stellar, w.owner, given)) === 'landed')
    log('D', what, given.hash)
  }
  await lands('paid, asked for while it was closed', early.toXdr())
  const dollar = new Asset(...(USDC.testnet.split(':') as [string, string]))
  await lands('a new coin', (await asks(w.owner, [Operation.changeTrust({ asset: dollar })])).toXdr())
  const call = Operation.invokeContractFunction({
    contract: XLM,
    function: 'transfer',
    args: call3(w.owner, 20_000_000n),
  })
  const contract = await whole(await asks(w.owner, [call]))
  const seen = await lookAt(stellar, contract.toXdr(), place)
  must('a contract’s call is read', seen.leaves[0]?.coin === 'native' && seen.leaves[0].units === 20_000_000n)
  // The same call, with one more yes in it that it doesn't use. A bad contract could use that later.
  const [o] = contract.operations
  if (o?.type !== 'invokeHostFunction') throw new Error('Not a call')
  const more = asOwner({
    contract: XLM,
    function: 'transfer',
    args: call3(w.owner, 990_000_000n),
    inside: [],
  })
  const trap = TransactionBuilder.cloneFrom(contract)
    .clearOperations()
    .addOperation(Operation.invokeHostFunction({ func: o.func, auth: [...(o.auth ?? []), more] }))
    .build()
  const caught = await lookAt(stellar, trap.toXdr(), place).catch((e) => e)
  must(
    `a yes it doesn’t use is refused (${caught})`,
    caught instanceof SiteStop && caught.why === 'unreadable',
  )
  await lands('a contract’s call', contract.toXdr())

  // Our reader refuses these. Stellar has to refuse the first two as well, if the reader ever had a hole.
  const bad = [
    Operation.setOptions({ signer: { ed25519PublicKey: shop, weight: 1 } }),
    Operation.accountMerge({ destination: shop }),
  ]
  for (const o of bad) {
    const t = await asks(w.owner, [o])
    const no = await lookAt(stellar, t.toXdr(), place).catch((e) => e)
    must('we refuse it', no instanceof SiteStop && no.why === 'protection')
    t.sign(key)
    await refused('Stellar lets the weak key change the address', send(stellar, t))
  }
  log('D', 'signers and merging: refused by us, and by Stellar')

  const kept = await giveYes(
    stellar,
    await lookAt(stellar, (await asks(w.owner, [pays(shop, '3')], 0)).toXdr(), place),
    w.owner,
    key,
  )
  await server.callOff('testnet', visit.id)
  await closes('D', w, 'they pressed Close now')
  await refused(
    'a paper from the visit still works',
    send(stellar, new Transaction(kept.envelope, net.passphrase)),
  )
  must('no key any more', !(await visitKey({ stellar, server, keys: me, wallet: w })))
  log('D', 'a paper the site kept back is worth nothing now')
}

/** Nobody does anything. It closes when its time is over. */
async function time() {
  const own = house(PORT + 1, { STAYS: '1000' })
  await own.up()
  const me = new Person()
  const w = await wallet('T', own.server, me)
  await opens('T', own.server, me, w)
  await closes('T', w, 'its time was over, with nobody there')
  own.kill()
}

/** Our server dies while it's open, and is back later. */
async function crash() {
  const own = house(PORT + 2, { STAYS: '1000' })
  await own.up()
  const me = new Person()
  const w = await wallet('X', own.server, me)
  await opens('X', own.server, me, w)
  own.kill()
  log('X', 'server killed while it’s open')
  await pause(3_000)
  await own.up()
  await closes('X', w, 'the server is back, and finished it')
  own.kill()
}

/** Our server dies for good. The device closes it with the paper it kept. */
async function gone() {
  const own = house(PORT + 3)
  await own.up()
  const me = new Person()
  const w = await wallet('G', own.server, me)
  const visit = await opens('G', own.server, me, w)
  own.kill()
  await closeNow(stellar, w.owner, visit)
  await closes('G', w, 'the server is gone, and the device closed it alone')
}

/** Without our server it never opens: nobody would be there to close it. */
async function never() {
  const own = house(PORT + 4)
  await own.up()
  const me = new Person()
  const w = await wallet('N', own.server, me)
  own.kill()
  const no = await openFor({ stellar, server: own.server, keys: me, wallet: w }).then(
    () => undefined,
    (e) => e,
  )
  must(`it doesn’t open (${JSON.stringify(no?.reason)})`, !!no)
  await sound(w)
  log('N', 'no server, so it stayed closed')
}

/** Our server is there and won't do it. This device could, and must not: it may be gone when it has to close again. */
async function refuses() {
  const me = new Person()
  const w = await wallet('R', main.server, me)
  let off = 0
  const server: OurServer = {
    ...main.server,
    change: async () => ({ ok: false, reason: { code: 'limit' } }),
    callOff: async () => void off++,
  }
  const no = await openFor({ stellar, server, keys: me, wallet: w }).then(
    () => undefined,
    (e) => e,
  )
  must(`it says so (${JSON.stringify(no?.reason)})`, no?.reason?.detail === 'no-server')
  must('our server heard that nobody waits', off === 1)
  // Whatever was on its way would be there by now.
  await pause(20_000)
  await sound(w)
  log('R', 'our server refused, so it stayed closed')
}

/** One device with this wallet, and one site whose answers this proof decides. */
function device(w: Locked, me: Person, box: { kept: Kept }, asks: SiteAsk[], answer: Answers) {
  let state = { wallet: { ...w, key: '', passkey: '' } } as unknown as State
  const who = { name: 'Proof', says: 'proof.example' }
  const look = async (_: string, ids: { id: string }[]) => {
    await pause(200)
    return ids.map(({ id }) => ({ id, seen: 1, at: 'here' as const, who, owner: w.owner, asks: [...asks] }))
  }
  const server = {
    ...main.server,
    sites: {
      look,
      answer,
      start: async () => ({ site: 's' }),
      end: async () => {},
      decide: async () => true,
    },
  } as OurServer
  const on = onSites({
    server,
    get: () => state,
    set: (next) => {
      state = { ...state, ...next }
    },
    stored: {
      get: () => box.kept,
      read: async () => box.kept,
      change: async (f) => {
        box.kept = f(box.kept)
      },
    },
    chain: async () => ({ ...chain, stellar }),
    withKeys: async (_, __, use) => use(me, ''),
  })
  return { ...on, now: () => state.sites }
}
type Answers = OurServer['sites']['answer']
const till = async (what: string, is: () => boolean | undefined, most = 60_000) => {
  for (const end = Date.now() + most; !is(); await pause(200)) must(what, Date.now() < end)
}

/** Answers that get lost, sites that are gone, and a paper nobody sends. What's said has to be true each time. */
async function lost() {
  const me = new Person()
  const w = await wallet('L', main.server, me)
  const wanted: SiteAsk[] = []
  const box = { kept: { wallets: [] } as unknown as Kept }
  const told: string[] = []
  const papers: string[] = []
  const tries = new Map<number, number>()
  const sends = (envelope: string) =>
    stellar.ask((s) => s.sendTransaction(new Transaction(envelope, net.passphrase)))
  const one = device(w, me, box, wanted, async (_, __, id, a) => {
    const n = (tries.get(id) ?? 0) + 1
    tries.set(id, n)
    if ('landed' in a) return !!told.push(`${id} ${a.landed}`)
    if (!('envelope' in a)) return true
    papers.push(a.envelope)
    // 2: the site gets it and sends it, and our server's answer is lost. Asked again, it has nothing waiting.
    if (id === 2 && n > 1) return false
    if (id === 2 || id === 5) await sends(a.envelope)
    if (id === 2) throw new Error('the answer got lost')
    return id !== 3
  })
  await one.connectSite('')
  await till('connected', () => !!one.now()?.all?.length)
  const ask = async (id: number, seconds: number, more = {}) => {
    const t = await asks(w.owner, [pays(shop, `0.${id}`)], seconds)
    const a = { id, envelope: t.toXdr(), sends: false, until: Date.now() + 300_000, ...more }
    wanted.push(a)
    const asked = await one.readAsk(a)
    if ('no' in asked) throw new Error(asked.no)
    return { a, asked }
  }
  const yes = () => one.now()?.yes
  const approves = async (id: number, end: string, seconds = 60, more = {}) => {
    const { a, asked } = await ask(id, seconds, more)
    const t = Date.now()
    const is = one.approve('s', a, asked)
    await till(`${id} ends as ${end}`, () => yes()?.ask === id && !!yes()?.end, 120_000)
    must(`${id}: ${end}, and it says ${yes()?.end}`, yes()?.end === end)
    log('L', `${id}: ${end}`, `${((Date.now() - t) / 1000).toFixed(1)}s`)
    return { a, asked, is }
  }
  await (await approves(1, 'landed', 0, { sends: true })).is
  must('the site heard that it landed', told.join() === '1 true')
  await (await approves(2, 'landed')).is
  const late = await approves(3, 'late')
  // A second window with the same memory. It may not sign that again.
  const two = device(w, me, box, wanted, async () => true)
  await two.connectSite('')
  await till('it knows that one is answered', () => !!two.now()?.all && two.now()?.signed?.includes('s 3'))
  must('and doesn’t show it', !two.now()?.all?.some((s) => s.at === 'here' && s.asks.some((a) => a.id === 3)))
  const twice = await two.approve('s', late.a, late.asked).then(
    () => undefined,
    (e) => e,
  )
  must(`not signed twice (${twice?.reason?.detail})`, twice?.reason?.detail === 'other-window')
  one.seenYes()

  // A page that was closed right after signing. The next one hands over that very paper.
  const { a, asked } = await ask(5, 60)
  const key = await visitKey({ stellar, server: main.server, keys: me, wallet: w })
  if (!key) throw new Error('No key')
  const given = await giveYes(stellar, asked, w.owner, key)
  const id = Object.keys(box.kept.given ?? {})[0] ?? ''
  const who = { name: 'Proof', says: 'proof.example' }
  const its = { ...given, site: 's', ask: 5, who, at: Date.now(), waits: a.until }
  box.kept = { ...box.kept, given: { [id]: [...(box.kept.given?.[id] ?? []), its] } }
  papers.length = 0
  one.load()
  await till('the closed page’s paper came to its end', () => yes()?.ask === 5 && !!yes()?.end)
  must(`and it landed (${yes()?.end})`, yes()?.end === 'landed')
  must('it was that paper, and only once', papers.join() === given.envelope)
  one.seenYes()
  log('L', 'a page closed in the middle: the next one finished it')

  // The site takes it and never sends it. It could for a year.
  const { a: long, asked: its4 } = await ask(4, 31_536_000)
  const is = one.approve('s', long, its4)
  await till('the site has it', () => yes()?.ask === 4 && yes()?.step === 'landing')
  await alone(async () => log('L', 'nothing else has to wait for it'))
  await till('it says the site keeps it', () => yes()?.end === 'waiting', 120_000)
  await one.closeVisit()
  await closes('L', w, 'they pressed Close now')
  await till('and after that it’s over', () => yes()?.end === 'over')
  await is
  await till('nothing is left open', () => !one.now()?.visit)
  must('and nothing to look after', box.kept.given?.[id]?.filter((g) => !g.over).length === 0)
  log('L', 'a paper nobody sends is over once the address is closed')
  one.seenYes()

  // We'd have to send this one, but its site stops waiting while the address is still being opened.
  papers.length = 0
  await (await approves(6, 'late', 0, { sends: true, until: Date.now() + 15_000 })).is
  must('it was never even signed', !box.kept.given?.[id]?.some((g) => g.ask === 6) && !papers.length)
  await one.closeVisit()
  await closes('L', w, 'it had opened for nothing')
  must('and nothing is left open', !one.now()?.visit)
}

/** Another change while it's open: that one closes it, and the visit is over. */
async function other() {
  const { server } = main
  const me = new Person()
  const w = await wallet('O', server, me)
  await opens('O', server, me, w)
  await change({ stellar, server, keys: me, wallet: w, want: { kind: 'renew' } })
  await closes('O', w, 'another change got in between')
}

/** A site puts a coin on it that nobody ever gave a contract. Afterwards the wallet has to be able to send that too. */
async function coin() {
  const { server } = main
  const me = new Person()
  const [w, issuer] = await Promise.all([wallet('C', server, me), fund()])
  const place = { owner: w.owner, guard: w.guard }
  const visit = await opens('C', server, me, w)
  const key = await visitKey({ stellar, server, keys: me, wallet: w })
  if (!key) throw new Error('No key')
  const its = new Asset('SITE', issuer.publicKey())
  const t = await asks(w.owner, [Operation.changeTrust({ asset: its })])
  const given = await giveYes(stellar, await lookAt(stellar, t.toXdr(), place), w.owner, key)
  await stellar.ask((s) => s.sendTransaction(new Transaction(given.envelope, net.passphrase)))
  must('the coin is on it', (await follow(stellar, w.owner, given)) === 'landed')
  await server.callOff('testnet', visit.id)
  await closes('C', w, 'with a new coin on it')
  const id = `SITE:${issuer.publicKey()}`
  while (!(await health(stellar, server, w)).coins.some((c) => c.id === id)) await pause(1_000)
  const then = await health(stellar, server, w)
  log('C', 'before', JSON.stringify(then))
  must('it says which coin can’t be sent', then.added?.[0] === id && then.added.length === 1)
  // It holds nothing else up: the address opens and closes again before that coin was made ready.
  const again = await opens('C', server, me, w)
  await server.callOff('testnet', again.id)
  await closes('C', w, 'open once more, with the coin as it was')
  await change({ stellar, server, keys: me, wallet: w, want: { kind: 'renew', heals: 'coins' } })
  await closes('C', w, 'the coin was made ready')
  const now = await health(stellar, server, w)
  must(`everything can be sent (${JSON.stringify(now)})`, now.stands === 'fine')
}

const [shop] = await Promise.all([fund().then((k: Keypair) => k.publicKey()), main.up()])
const all = { day, time, crash, gone, never, refuses, other, coin, lost }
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
