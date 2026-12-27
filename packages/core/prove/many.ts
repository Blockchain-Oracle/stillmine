/** How many coins one permission, and one renewal, can carry. Measured, not guessed. */
import { Account, Asset, BASE_FEE, Operation, TransactionBuilder } from '@stellar/stellar-sdk'
import { block, type Renewal, readAccount, readPermissions, send } from '../src/chain/index.ts'
import { fund, log, must, net, Payer, Person, stellar, XLM } from './kit.ts'
import { make } from './wallet.ts'

const factory = net.factory
const [payer, issuer] = await Promise.all([fund().then((k) => new Payer(k)), fund()])
const carriers = await Promise.all(Array.from({ length: 10 }, () => fund()))
const codes = Array.from({ length: Number(process.argv[2] ?? 40) }, (_, i) => `COIN${i}`)
const coins = codes.map((c) => new Asset(c, issuer.publicKey()))
let first = 0n
await Promise.all(
  carriers.map(async (k, n) => {
    for (let i = n; i < coins.length; i += carriers.length) {
      const a = await readAccount(stellar, k.publicKey())
      const raw = new TransactionBuilder(new Account(k.publicKey(), a.sequence.toString()), {
        fee: BASE_FEE,
        networkPassphrase: net.passphrase,
      })
        .addOperation(Operation.createStellarAssetContract({ asset: coins[i] as Asset }))
        .setTimeout(120)
        .build()
      const t = await stellar.ask((s) => s.prepareTransaction(raw))
      t.sign(k)
      const l = await send(stellar, t)
      if (!first) {
        first = l.fee
        log('many', `a coin's contract costs ${Number(l.fee) / 1e7} XLM`)
      }
    }
  }),
)
log('many', `${coins.length} coin contracts made`)
const grants = [{ coin: XLM }, ...coins.map((c) => ({ coin: c.contractId(net.passphrase) }))]
for (const n of (process.argv[3] ?? '10,20,30,41').split(',').map(Number)) {
  try {
    const w = await make(`n${n}`, factory, payer, new Person(), [], grants.slice(0, n), 4)
    const { transaction: r, from } = w.renewals[0] as Renewal
    const all = grants.slice(0, n).map((g) => g.coin)
    const ends = async () => (await readPermissions(stellar, all, w.owner, w.guard)).map((p) => p.until)
    const before = await ends()
    while ((await block(stellar)) <= from) await new Promise((next) => setTimeout(next, 1_000))
    const { fee, hash } = await payer.waiting(r)
    const after = await ends()
    must(
      `every one of ${n} coins ends later`,
      after.every((until, i) => until > (before[i] as number)),
    )
    log(`n${n}`, `renewed: ${Math.round(r.toXdr().length / 1024)} KB, ${Number(fee) / 1e7} XLM`, hash)
  } catch (e) {
    log(`n${n}`, `STOPS: ${String((e as Error).message).slice(0, 300)}`)
  }
}
