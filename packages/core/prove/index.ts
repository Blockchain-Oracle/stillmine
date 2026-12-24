/** Proves the money rules on Stellar's test network. Every line is a real transaction. `pnpm prove` */

import { Asset, Keypair, Operation } from '@stellar/stellar-sdk'
import {
  appKey,
  during,
  newNumber,
  numberOf,
  openSafe,
  readAccount,
  readGuard,
  send,
  strongKey,
} from '../src/chain/index.ts'
import { NETWORKS, PAPERS } from '../src/config/index.ts'
import { fund, log, must, net, ONE, Payer, Person, refused, stellar } from './kit.ts'
import { make, pay, prepare, reopen } from './wallet.ts'

const factory = process.env.FACTORY ?? NETWORKS.testnet.factory

/** A new wallet pays, the old key is worthless, and a retry never pays twice. */
async function T1() {
  const [payer, shop] = [new Payer(await fund()), await fund()]
  const me = new Person()
  const words = new Person()
  const w = await make('T1', factory, payer, me, [words])
  const { number, landed } = await pay(w, payer, me, shop.publicKey(), 20n * ONE)
  log('T1', `paid from the same address, ${Number(landed.fee) / 1e7} XLM`, landed.hash)

  const again = await refused('the same number again', pay(w, payer, me, shop.publicKey(), 20n * ONE, number))
  must('the guard says it already happened', again.code === 1)
  const old = await refused(
    'an old number',
    pay(w, payer, me, shop.publicKey(), ONE, newNumber(number.made - 9_000)),
  )
  must('the guard says the number is old', old.code === 11)
  const thief = await refused('a key that is not listed', pay(w, payer, new Person(), shop.publicKey(), ONE))
  log(
    'T1',
    `refused: same number (${again.code}), old number (${old.code}), a stranger's key (${thief.message.slice(0, 60)})`,
  )

  const account = await readAccount(stellar, w.owner)
  const steal = during(w.owner, account.sequence + 1n, net.passphrase)
    .addOperation(Operation.payment({ destination: shop.publicKey(), asset: Asset.native(), amount: '1' }))
    .build()
  steal.sign(w.oldKey)
  const robbed = await refused('the real old key', send(stellar, steal))
  log('T1', `the real old key is refused: ${robbed.message.match(/tx\w+/i)?.[0]}`)
  const found = await reopen(w, words)
  must('backup words alone can open the safe', !!found.secret)
  log('T1', 'backup words alone can open the wallet for a change')
}

/** The device dies between opening and closing. The server closes, and another device still has a way in. */
async function T5() {
  const [payer, shop] = [new Payer(await fund()), await fund()]
  const [phone, laptop] = [new Person(), new Person()]
  const w = await make('T5', factory, payer, phone, [laptop])
  const change = await prepare(w, payer, phone, [phone.reader, laptop.reader])
  log('T5', 'next safe stored, closing signed and handed over')
  await refused('closing before opening', payer.waiting(change.close))
  const open = await payer.waiting(change.open)
  log('T5', 'opened', open.hash)

  const app = appKey(change.secret)
  const lets = during(w.owner, numberOf(change.open) + 1n, net.passphrase)
    .addOperation(Operation.setOptions({ signer: { ed25519PublicKey: app.publicKey(), weight: 1 } }))
    .build()
  lets.sign(strongKey(change.secret, 'first'))
  await payer.waiting(lets)
  const acts = during(w.owner, numberOf(change.open) + 2n, net.passphrase)
    .addOperation(Operation.payment({ destination: shop.publicKey(), asset: Asset.native(), amount: '3' }))
    .build()
  acts.sign(app)
  log('T4', 'an app acts with the weak key', (await payer.waiting(acts)).hash)
  const greedy = during(w.owner, numberOf(change.open) + 3n, net.passphrase)
    .addOperation(
      Operation.setOptions({ signer: { ed25519PublicKey: Keypair.random().publicKey(), weight: 2 } }),
    )
    .build()
  greedy.sign(app)
  await refused('the weak key changing the account', payer.waiting(greedy))

  log('T5', 'the phone dies here')
  const closed = await payer.waiting(change.close)
  log('T5', 'closed without it', closed.hash)
  const account = await readAccount(stellar, w.owner)
  must('no one-time keys left', !account.signers.some((s) => s.kind === 'key' && s.weight > 0))
  must('all six papers again', account.signers.filter((s) => s.kind === 'approved').length === PAPERS)

  const second = await prepare(w, payer, laptop, [phone.reader, laptop.reader])
  await payer.waiting(second.open)
  await payer.waiting(second.close)
  must('still closed', (await readAccount(stellar, w.owner)).oldKey === 0)
  await pay(w, payer, laptop, shop.publicKey(), ONE)
  log('T5', 'the laptop opened, closed and paid afterwards')
}

/** A removed device can't pay and can't read the next safe. */
async function T6() {
  const [payer, shop] = [new Payer(await fund()), await fund()]
  const [phone, stolen] = [new Person(), new Person()]
  const w = await make('T6', factory, payer, phone, [stolen])
  await pay(w, payer, stolen, shop.publicKey(), ONE)
  const { secret } = await reopen(w, stolen)
  const change = await prepare(w, payer, phone, [phone.reader], { stay: [phone.name] })
  await payer.waiting(change.open)
  const closed = await payer.waiting(change.close)
  log('T6', 'device removed and the account re-closed', closed.hash)
  await refused('the removed device paying', pay(w, payer, stolen, shop.publicKey(), ONE))
  const state = await readGuard(stellar, w.guard)
  const next = state?.safes.at(-1)
  let read = false
  try {
    if (next) openSafe(next, stolen.name, stolen.sealing, net.passphrase)
    read = true
  } catch {}
  must('the removed device cannot read the next safe', !read)
  const account = await readAccount(stellar, w.owner)
  const old = during(w.owner, account.sequence + 1n, net.passphrase)
    .addOperation(Operation.payment({ destination: shop.publicKey(), asset: Asset.native(), amount: '1' }))
    .build()
  old.sign(strongKey(secret, 'first'))
  await refused('the old one-time key', payer.waiting(old))
  log('T6', 'removed device refused three ways: paying, the next safe, the old one-time key')
}

/** A renewal needs no key, only its block. Three wallets, because what one costs has a little chance in it. */
async function T9() {
  const payer = new Payer(await fund())
  const wallets = await Promise.all(
    [1, 2, 3].map(() => make('T9', factory, payer, new Person(), [], undefined, 14)),
  )
  const firsts = wallets.flatMap((w) => w.renewals.slice(0, 1))
  const early = await refused(
    'a renewal before its block',
    payer.waiting((firsts[2] ?? firsts[0])?.transaction as never),
  )
  log('T9', `too early is refused: ${early.message.match(/tx\w+/i)?.[0]}`)
  const last = Math.max(...firsts.map((r) => r.from))
  while ((await stellar.ask((s) => s.getLatestLedger())).sequence < last)
    await new Promise((d) => setTimeout(d, 700))
  const renewed = await Promise.all(firsts.map((r) => payer.waiting(r.transaction)))
  for (const r of renewed) log('T9', `renewed by its block alone, ${Number(r.fee) / 1e7} XLM`, r.hash)
}

const all = { T1, T5, T6, T9 }
const only = process.argv.slice(2)
const runs = Object.entries(all).filter(([name]) => !only.length || only.includes(name))
const results = await Promise.allSettled(runs.map(([, run]) => run()))
for (const [i, r] of results.entries()) {
  if (r.status === 'fulfilled') {
    log(runs[i]?.[0] ?? '', 'PASSED')
    continue
  }
  log(runs[i]?.[0] ?? '', `FAILED ${r.reason?.stack ?? JSON.stringify(r.reason)}`)
  process.exitCode = 1
}
