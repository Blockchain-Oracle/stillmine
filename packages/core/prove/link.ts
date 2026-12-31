/**
 * Money by link, on testnet, with everything going wrong on purpose. The sender and whoever takes it are two devices that
 * only share the link's own text. `pnpm prove:link <which…>`, two at a time at most.
 */
import { Account, Claimant, Keypair, Operation, TransactionBuilder, xdr } from '@stellar/stellar-sdk'
import { asset, readAccount, send } from '../src/chain/index.ts'
import { homePaper, signHome } from '../src/chain/link.ts'
import { atMinute, LINK, minuteOf } from '../src/config/index.ts'
import type { Action, Send } from '../src/flow/index.ts'
import { readLink, readTake, type Take } from '../src/people/links.ts'
import { toTake } from '../src/people/make-link.ts'
import { readHistory } from '../src/read/home.ts'
import { readAccount as holds } from '../src/read/index.ts'
import { bringHome, type Held, lookAt, take } from '../src/send/link.ts'
import { device as blank } from './device.ts'
import { house } from './house.ts'
import { fund, log, must, net, ONE, stellar } from './kit.ts'

const which = process.argv.slice(2)
if (!which.length) which.push('take')
const own = house(Number(process.env.PORT ?? 8811), { LOOK: '5000' })
await own.up()
const pause = (ms: number) => new Promise((d) => setTimeout(d, ms))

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

const [issuer, bank] = await Promise.all([fund(), fund()])
const COIN = `TRY:${issuer.publicKey()}`
const it = { id: COIN, code: 'TRY' }
const xlm = { id: 'native', code: 'XLM' }
// A coin nobody holds doesn't exist, and our server says so.
await classic(
  [bank, issuer],
  Operation.changeTrust({ asset: asset(COIN) }),
  Operation.payment({
    ...{ source: issuer.publicKey(), destination: bank.publicKey() },
    ...{ asset: asset(COIN), amount: '10' },
  }),
)

/** A new wallet that has the coin's line, and some money if it's the sender. */
async function person(name: string, money?: string) {
  const d = blank(own.server, own.url)
  await d.w.start()
  await d.w.create('testnet')
  await d.w.confirmKey()
  const owner = d.w.get().wallet?.owner ?? ''
  must(`${name} has a wallet`, !!owner)
  await d.w.change({ kind: 'coin', coin: COIN })
  const { change } = d.w.get()
  must(`${name} has room for the coin (${JSON.stringify(change)})`, change?.step === 'done')
  await d.w.seen()
  if (money) {
    await classic([issuer], Operation.payment({ destination: owner, asset: asset(COIN), amount: money }))
    await classic([bank], Operation.payment({ destination: owner, asset: asset('native'), amount: '30' }))
  }
  log('L', `${name}`, owner)
  return { ...d, owner }
}
const bayo = await person('Bayo, who sends', '100')
const ada = await person('Ada, who takes')

const has = async (who: string, coin: string) =>
  Number((await holds(net, who)).coins.find((c) => c.id === coin)?.amount ?? 0)
const near = (a: number, b: number, by = 1e-9) => Math.abs(a - b) < by
/** What the link's address pays Stellar, out of the bit of XLM that comes home. */
const FEES = 0.0003
async function soon(what: string, ok: () => Promise<boolean>) {
  for (let i = 0; i < 25; i++) {
    if (await ok().catch(() => false)) return
    await pause(1_000)
  }
  throw new Error(`Not true: ${what}`)
}
/** Sends one, and comes back with nothing but what a message would carry. */
async function sendLink(coin: Send['coin'], amount: bigint, minutes = 7 * 1_440) {
  const link = minuteOf(Date.now()) + minutes
  const what: Send = { kind: 'send', coin, amount: amount.toString(), to: '', link }
  const id = await bayo.w.pay(await bayo.w.prepare(what))
  const now = () => bayo.w.get().actions.find((a) => a.id === id) as Action
  for (let i = 0; now().state !== 'done'; i++) {
    if (now().state === 'failed' || i > 600) throw new Error(JSON.stringify({ ...now(), job: undefined }))
    await pause(100)
  }
  const key = bayo.w.linkKey(id)
  if (!key) throw new Error('No key')
  const text = toTake('https://example.com', { network: 'testnet', key })
  const read = readLink(text)
  const opened = read?.kind === 'take' ? readTake(read.text) : undefined
  if (!opened) throw new Error('Not a link')
  const a = now()
  const { to } = a.what as Send
  must('the action knows where it went', to === a.job.link?.helper)
  return { id, link, opened, action: a, address: to }
}
/** What whoever opened it sees. */
async function behind(t: Take, w = ada.w): Promise<Held> {
  for (let i = 0; i < 20; i++) {
    const h = await w.behind(t).catch(() => undefined)
    if (h) return h
    await pause(1_000)
  }
  throw new Error('Nothing behind it')
}
const newest = async (who: string) => (await readHistory(net, who)).rows[0]
const until = async (minute: number, more = 0) => {
  const ms = atMinute(minute) + more - Date.now()
  if (ms > 0) await pause(ms)
}

const proofs: Record<string, () => Promise<void>> = {
  /** Twenty of a coin, and then some XLM: every coin arrives, and every XLM that went along comes home. */
  async take() {
    for (const [coin, amount] of [
      [it, 20],
      [xlm, 3],
    ] as const) {
      const [money, lent, hers] = await Promise.all([
        has(bayo.owner, coin.id),
        has(bayo.owner, 'native'),
        has(ada.owner, coin.id),
      ])
      const l = await sendLink(coin, BigInt(amount) * ONE)
      const row = async () => (await readHistory(net, bayo.owner)).rows.find((r) => r.link)
      await soon('his history says it waits', async () => (await row())?.link?.state === 'open')
      const h = await behind(l.opened)
      must('she sees who, how much and until when', h.by === bayo.owner && Number(h.amount) === amount)
      must('the date is the one he chose', h.until === atMinute(l.link) && h.state === 'open')
      const began = Date.now()
      const took = await ada.w.take(l.opened, h)
      must(`taken (${JSON.stringify(took)})`, took.type === 'taken')
      log('L', `${amount} ${coin.code} taken in ${((Date.now() - began) / 1000).toFixed(1)} s`)
      await soon('she has it', async () => near(await has(ada.owner, coin.id), hers + amount))
      await soon('only that much is gone', async () =>
        near(await has(bayo.owner, coin.id), money - amount, FEES),
      )
      if (coin !== xlm)
        await soon('and his XLM came home', async () => near(await has(bayo.owner, 'native'), lent, FEES))
      await soon('his history says who took it', async () => {
        const r = await row()
        return r?.link?.state === 'taken' && r.who === ada.owner && r.kind === 'sent'
      })
      await soon('hers says who sent it', async () => {
        const r = await newest(ada.owner)
        return r?.kind === 'received' && r.who === bayo.owner && !!r.link && !r.memo
      })
      const again = await behind(l.opened)
      must('opened again, it says it was taken', again.state === 'taken' && again.to === ada.owner)
      const { type } = await ada.w.take(l.opened, h)
      must('taking it twice gives nothing twice', type === 'taken')
      await pause(4_000)
      must('once', near(await has(ada.owner, coin.id), hers + amount))
    }
  },

  /** He changes his mind. The passkey makes the key again, also on this device after everything was forgotten. */
  async cancel() {
    const [money, lent] = await Promise.all([has(bayo.owner, COIN), has(bayo.owner, 'native')])
    const l = await sendLink(it, 5n * ONE)
    const again = blank(own.server, own.url, bayo.passkeys, bayo.kept())
    await again.w.start()
    must('this page never saw the link', again.w.linkKey(l.id) === undefined)
    const made = await again.w.makeLink({ address: l.address, number: l.id })
    must('the passkey makes the same link', !!made && Buffer.from(made).equals(Buffer.from(l.opened.key)))
    const s = { address: l.address, number: l.id, coin: COIN, units: 5n * ONE }
    must('hers can’t', (await ada.w.takeBack(s)) === 'elsewhere')
    must('home', (await again.w.takeBack(s)) === 'home')
    await soon(
      'every coin and every XLM',
      async () =>
        near(await has(bayo.owner, COIN), money) && near(await has(bayo.owner, 'native'), lent, FEES),
    )
    const h = await behind(l.opened)
    must('she sees it went back', h.state === 'back')
    must('and can’t take it', (await ada.w.take(l.opened, { ...h, state: 'open' })).type === 'gone')
    await soon('his history says so', async () => {
      const r = await newest(bayo.owner)
      return r?.kind === 'back' && r.link?.state === 'back'
    })
    log('L', 'cancelled with the passkey alone')
  },

  /** Both in the same second. One of them gets it, and both are told the truth. */
  async race() {
    for (let i = 0; i < 3; i++) {
      const [his, hers] = await Promise.all([has(bayo.owner, COIN), has(ada.owner, COIN)])
      const l = await sendLink(it, 2n * ONE)
      const h = await behind(l.opened)
      const [back, took] = await Promise.all([
        bayo.w.takeBack({ address: l.address, number: l.id, coin: COIN, units: 2n * ONE }),
        ada.w.take(l.opened, h),
      ])
      log('L', `race ${i + 1}: he hears "${back}", she hears "${took.type}"`)
      const ok = (back === 'home' && took.type === 'gone') || (back === 'taken' && took.type === 'taken')
      must('one of them, and both know', ok)
      await soon('the money agrees', async () =>
        back === 'home'
          ? near(await has(bayo.owner, COIN), his)
          : near(await has(bayo.owner, COIN), his - 2) && near(await has(ada.owner, COIN), hers + 2),
      )
    }
  },

  /** The link was in a group. Two people take it at once. */
  async twice() {
    const mal = await person('Mal, who also has the link')
    const l = await sendLink(it, 4n * ONE)
    const h = await behind(l.opened)
    const both = await Promise.all([ada.w.take(l.opened, h), mal.w.take(l.opened, h)])
    log('L', `they hear ${both.map((b) => b.type).join(' and ')}`)
    must(
      'one of them',
      both
        .map((b) => b.type)
        .sort()
        .join() === 'gone,taken',
    )
    const gone = both.find((b) => b.type === 'gone')
    must('the other hears that it was taken', gone?.type === 'gone' && gone.now.state === 'taken')
  },

  /** Somebody watches the network and wants it to be theirs. */
  async redirect() {
    const l = await sendLink(it, 3n * ONE)
    const thief = await fund()
    await classic([thief], Operation.changeTrust({ asset: asset(COIN) }))
    const { link } = l.action.job
    if (!link) throw new Error('No papers')
    // Everything our server knows: the papers. Written to pay somebody else, with the signatures it has.
    const lent = { ...link, owner: thief.publicKey() }
    const t = homePaper(lent, 'back', 0, net.passphrase)
    // By hand: Stellar's library won't add one that isn't right, and a thief wouldn't use it.
    const hint = Keypair.fromPublicKey(l.address).signatureHint()
    const signature = Buffer.from(link.papers.back[0] ?? '', 'base64')
    t.signatures.push(new xdr.DecoratedSignature({ hint, signature }))
    const first = await send(stellar, t).then(
      () => 'paid',
      (e: Error) => e.message,
    )
    must(`refused (${first.slice(0, 90)})`, first !== 'paid')
    // And with the thief's own signatures.
    const theirs = signHome({ ...lent, until: minuteOf(Date.now()) - 1 }, thief, net.passphrase)
    const u = homePaper({ ...lent, until: minuteOf(Date.now()) - 1 }, 'back', 0, net.passphrase)
    u.addSignature(thief.publicKey(), theirs.back[0] ?? '')
    const no = await send(stellar, u).then(
      () => 'paid',
      (e: Error) => e.message,
    )
    must(`refused (${no.slice(0, 90)})`, no !== 'paid')
    // The real ones, a week early.
    const early = homePaper({ ...link, owner: bayo.owner }, 'back', 0, net.passphrase)
    early.addSignature(l.address, link.papers.back[0] ?? '')
    const why = await send(stellar, early).then(
      () => 'paid',
      (e: Error & { detail?: string }) => e.detail ?? e.message,
    )
    must(`too early (${why.slice(0, 120)})`, /too_?early/i.test(why))
    must('and she still gets it', (await ada.w.take(l.opened, await behind(l.opened))).type === 'taken')
    log('L', 'nobody could turn it to themselves, and nobody could send it home early')
  },

  /** A stranger puts a speck of the coin there, so the address can't simply be closed. */
  async speck() {
    const hers = await has(ada.owner, COIN)
    const l = await sendLink(it, 6n * ONE)
    await classic(
      [issuer],
      Operation.payment({ destination: l.address, asset: asset(COIN), amount: '0.0000001' }),
    )
    must('taken all the same', (await ada.w.take(l.opened, await behind(l.opened))).type === 'taken')
    await soon('with the speck', async () => near(await has(ada.owner, COIN), hers + 6.0000001))
  },

  /** One lands after she looked and before her try does. The address can't be closed then, and she still gets it. */
  async between() {
    const hers = await has(ada.owner, COIN)
    const l = await sendLink(it, 6n * ONE)
    const h = await behind(l.opened)
    let specks = 0
    const slow: typeof stellar = {
      network: net,
      ask: (question) =>
        stellar.ask((server) =>
          question(
            new Proxy(server, {
              get: (of, name) => {
                const own = Reflect.get(of, name)
                if (name !== 'sendTransaction' || specks)
                  return typeof own === 'function' ? own.bind(of) : own
                return async (t: Parameters<typeof of.sendTransaction>[0]) => {
                  specks++
                  const speck = { destination: l.address, asset: asset(COIN), amount: '0.0000001' }
                  await classic([issuer], Operation.payment(speck))
                  return of.sendTransaction(t)
                }
              },
            }),
          ),
        ),
    }
    const took = await take(slow, l.opened, h, ada.owner)
    must(`taken all the same (${JSON.stringify(took)}, ${specks})`, took.type === 'taken' && specks === 1)
    await soon('with the speck', async () => near(await has(ada.owner, COIN), hers + 6.0000001))
    await soon(
      'and then it was closed',
      async () => !(await readAccount(stellar, l.address).catch(() => undefined)),
    )
  },

  /** Whoever has the link puts the money aside for themselves, and closes the address into its sender. */
  async aside() {
    const l = await sendLink(it, 5n * ONE)
    const key = Keypair.fromRawEd25519Seed(Buffer.from(l.opened.key))
    const mal = await fund()
    await classic([mal], Operation.changeTrust({ asset: asset(COIN) }))
    await classic([bank], Operation.payment({ destination: l.address, asset: asset('native'), amount: '1' }))
    await classic(
      [key],
      Operation.createClaimableBalance({
        ...{ asset: asset(COIN), amount: '5' },
        claimants: [new Claimant(mal.publicKey())],
      }),
      Operation.changeTrust({ asset: asset(COIN), limit: '0' }),
    )
    const s = { address: l.address, number: l.id, coin: COIN, units: 5n * ONE }
    const h = await lookAt(stellar, l.opened)
    must(`nothing is offered (${JSON.stringify(h)})`, h?.state === 'taken' || h?.state === 'gone')
    const found = await fetch(`${net.horizon}/claimable_balances?claimant=${mal.publicKey()}`)
    const { _embedded } = (await found.json()) as { _embedded: { records: { id: string }[] } }
    await classic([mal], Operation.claimClaimableBalance({ balanceId: _embedded.records[0]?.id ?? '' }))
    must('cancelling says it was taken', (await bayo.w.takeBack(s)) === 'taken')
    await soon('and so does his history', async () => {
      const r = (await readHistory(net, bayo.owner)).rows.find((x) => x.link?.address === l.address)
      return r?.kind === 'sent' && r.link?.state === 'taken'
    })
  },

  /** A cheat pays the money back to themselves in two halves, and still hands out the link. */
  async halves() {
    const l = await sendLink(it, 4n * ONE)
    const h = await behind(l.opened)
    const key = Keypair.fromRawEd25519Seed(Buffer.from(l.opened.key))
    const half = Operation.payment({ destination: bayo.owner, asset: asset(COIN), amount: '2' })
    await classic([key], half)
    const now = await behind(l.opened)
    must(`she sees what's really there (${now.amount})`, now.state === 'open' && Number(now.amount) === 2)
    await classic([key], half)
    must('and then that nothing is', (await behind(l.opened)).state !== 'open')
    const began = Date.now()
    const took = await ada.w.take(l.opened, h)
    const s = (Date.now() - began) / 1000
    must(`never "still there" (${took.type}, ${s.toFixed(1)} s)`, took.type === 'gone' && s < 30)
    await soon('back', async () => (await lookAt(stellar, l.opened))?.state === 'back')
  },

  /** A thousand specks, so how it ended is far behind them. */
  async crowd() {
    const l = await sendLink(it, 3n * ONE)
    const speck = Operation.payment({ destination: l.address, asset: asset(COIN), amount: '0.0000001' })
    for (let i = 0; i < 11; i++) await classic([issuer], ...Array.from({ length: 100 }, () => speck))
    const h = await behind(l.opened)
    must('still hers to take', h.state === 'open' && Number(h.amount) === 3)
    must('taken', (await ada.w.take(l.opened, h)).type === 'taken')
    await soon('and it says so', async () => {
      const again = await lookAt(stellar, l.opened)
      return again?.state === 'taken' && again.to === ada.owner
    })
  },

  /** Her clock is ten minutes slow, and then his is ten minutes fast. */
  async clock() {
    const real = Date.now
    const wrong = async <T>(minutes: number, work: () => Promise<T>) => {
      Date.now = () => real() + minutes * 60_000
      try {
        return await work()
      } finally {
        Date.now = real
      }
    }
    for (const minutes of [-10, 10]) {
      const l = await sendLink(it, 1n * ONE)
      const h = await behind(l.opened)
      const took = await wrong(minutes, () => ada.w.take(l.opened, h))
      must(`taken with a clock ${minutes} minutes off (${JSON.stringify(took)})`, took.type === 'taken')
      const m = await sendLink(it, 1n * ONE)
      const s = { address: m.address, number: m.id, coin: COIN, units: ONE }
      must('and cancelled', (await wrong(minutes, () => bayo.w.takeBack(s))) === 'home')
    }
  },

  /** Every answer about our try gets lost on the way back. */
  async lost() {
    const hers = await has(ada.owner, COIN)
    const l = await sendLink(it, 7n * ONE)
    const h = await behind(l.opened)
    let sent = 0
    const deaf: typeof stellar = {
      network: net,
      ask: (question) =>
        stellar.ask(async (server) => {
          const answer = await question(server)
          if (answer && typeof answer === 'object' && 'hash' in answer) {
            sent++
            throw new Error('The line went dead')
          }
          return answer
        }),
    }
    const took = await take(deaf, l.opened, h, ada.owner)
    must(`it was sent, and no answer came (${sent})`, sent > 0)
    must('she still hears that she has it', took.type === 'taken')
    await soon('once', async () => near(await has(ada.owner, COIN), hers + 7))
    log('L', 'the answer was lost, and Stellar’s own history told her')
  },

  /** Nobody takes them. Our server brings one home on its date, and one with a speck on it. */
  async home() {
    const [money, lent] = await Promise.all([has(bayo.owner, COIN), has(bayo.owner, 'native')])
    const minutes = LINK.shortest + 1
    const [a, b, c] = [
      await sendLink(it, 8n * ONE, minutes),
      await sendLink(it, 9n * ONE, minutes),
      await sendLink(xlm, 2n * ONE, minutes),
    ]
    await classic(
      [issuer],
      Operation.payment({ destination: b.address, asset: asset(COIN), amount: '0.0000001' }),
    )
    await until(a.link, -20_000)
    for (const l of [a, b, c])
      must('still there 20 seconds before', (await lookAt(stellar, l.opened))?.state === 'open')
    await until(c.link, 25_000)
    for (const l of [a, b, c])
      await soon('home', async () => (await lookAt(stellar, l.opened))?.state === 'back')
    await soon('every coin', async () => near(await has(bayo.owner, COIN), money))
    log('L', 'nobody took them, and our server brought all three home on the minute')
    // What the speck keeps there is on his Home, and the passkey fetches it.
    let left: { helper: string; number: string; coin: string } | undefined
    for (let i = 0; i < 80 && !left; i++) {
      left = (await own.server.home('testnet', bayo.owner)).leftovers?.find((x) => x.helper === b.address)
      if (!left) await pause(1_000)
    }
    must('Home says something is left there', !!left)
    must('fetched', !!left && (await bayo.w.fetchBack(left)))
    await soon('every XLM', async () => near(await has(bayo.owner, 'native'), lent, 4 * FEES))
  },

  /** Our server is gone for good. His own device brings it home. */
  async alone() {
    const money = await has(bayo.owner, COIN)
    const l = await sendLink(it, 10n * ONE, LINK.shortest)
    own.kill()
    log('L', 'our server is gone')
    await until(l.link, -15_000)
    const soonest = await bringHome(stellar, l.action).then(
      () => 'home',
      (e: Error & { detail?: string }) => e.detail ?? e.message,
    )
    must(`not a second early (${soonest.slice(0, 100)})`, /too_?early/i.test(soonest))
    await until(l.link, 10_000)
    must('home', (await bringHome(stellar, l.action)) === 'back')
    await soon('every coin', async () => near(await has(bayo.owner, COIN), money))
    must('and a second look finds nothing to do', (await bringHome(stellar, l.action)) === 'gone')
    log('L', 'his own device brought it home, with the papers alone')
  },
}

for (const name of which) {
  const proof = proofs[name]
  if (!proof) throw new Error(`One of: ${Object.keys(proofs).join(' ')}`)
  await proof()
  log('L', `${name}: PASSED`)
}
own.kill()
process.exit(0)
