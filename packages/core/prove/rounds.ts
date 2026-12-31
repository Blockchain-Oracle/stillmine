/**
 * One round of Up or Down with real Testnet money: two quantum-safe wallets on two sides, one of them paying in Lumens.
 * Then what Stellar has, what somebody who comes too late hears, and everybody paid by a stranger. About a quarter of an
 * hour, because the round is a real one. `pnpm prove:rounds`
 */
import { Account, Asset, Operation, type rpc, TransactionBuilder } from '@stellar/stellar-sdk'
import { connect, readAccount, send, type Tree } from '../src/chain/index.ts'
import { ROUND, ROUNDS, USDC } from '../src/config/index.ts'
import { type Action, type Bet, isRunning, spent, whyFailed } from '../src/flow/index.ts'
import { readHistory } from '../src/read/home.ts'
import { readAccount as holds } from '../src/read/index.ts'
import {
  closesAt,
  endsAt,
  gets,
  nextRound,
  other,
  paidFor,
  readMine,
  readPots,
  roundCalls,
  roundName,
  type Side,
} from '../src/rounds/index.ts'
import { device } from './device.ts'
import { house } from './house.ts'
import { fund, log, must, net, ONE } from './kit.ts'

const own = house(Number(process.env.PORT ?? 8823))
const stellar = connect(net)
const [bank] = await Promise.all([fund(), own.up()])
const pause = (ms: number) => new Promise((d) => setTimeout(d, ms))
const seconds = () => Date.now() / 1_000
const until = (time: number) => pause(Math.max(0, time - seconds()) * 1_000)
const at = ROUNDS.testnet?.at as string
const [xlm, usd] = [
  { id: 'native', code: 'XLM' },
  { id: USDC.testnet, code: 'USDC' },
]

async function wallet() {
  const me = device(own.server, own.url)
  await me.w.start()
  await me.w.create('testnet')
  await me.w.confirmKey()
  const { owner = '', guard = '' } = me.w.get().wallet ?? {}
  must('a wallet', !!owner)
  const { sequence } = await readAccount(stellar, bank.publicKey())
  const t = new TransactionBuilder(new Account(bank.publicKey(), sequence.toString()), {
    ...{ fee: '10000', networkPassphrase: net.passphrase },
  })
    .addOperation(Operation.payment({ destination: owner, asset: Asset.native(), amount: '900' }))
    .setTimeout(60)
    .build()
  t.sign(bank)
  await send(stellar, t)
  const has = async (coin: string) =>
    BigInt(
      Math.round(
        Number((await holds(net, owner)).coins.find((c) => c.id === coin)?.amount ?? 0) * Number(ONE),
      ),
    )
  const now = (id: string) => me.w.get().actions.find((a) => a.id === id) as Action
  async function over(id: string) {
    for (let i = 0; isRunning(now(id)) && i < 1_800; i++) await pause(100)
    return now(id)
  }
  return { ...me, owner, guard, has, over }
}
type Wallet = Awaited<ReturnType<typeof wallet>>
/** A call anybody may make, paid by a stranger. */
async function anybody(call: Tree) {
  const { sequence } = await readAccount(stellar, bank.publicKey())
  const t = new TransactionBuilder(new Account(bank.publicKey(), sequence.toString()), {
    ...{ fee: '1000000', networkPassphrase: net.passphrase },
  })
    .addOperation(
      Operation.invokeContractFunction({ contract: call.contract, function: call.function, args: call.args }),
    )
    .setTimeout(60)
    .build()
  const ready = await stellar.ask((s: rpc.Server) => s.prepareTransaction(t))
  ready.sign(bank)
  return send(stellar, ready)
}

const [ada, ben] = [await wallet(), await wallet()]
log('U', 'two wallets', `${ada.owner} ${ben.owner}`)

let round = nextRound('BTC', 5, seconds())
// Enough time for four bets.
if (closesAt(round) - seconds() < 100) {
  await until(closesAt(round) + 1)
  round = nextRound('BTC', 5, seconds())
}
log('U', roundName(round), `closes in ${Math.round(closesAt(round) - seconds())} s`)

const wants = (side: Side, dollars: bigint, coin: Bet['coin'], amount: bigint): Bet => ({
  ...{ kind: 'bet', coin, amount: String(amount), round, side, puts: String(dollars * ONE) },
  ...(coin.id !== usd.id && { way: { route: '', costs: '0', moves: 100 } }),
})
async function bets(w: Wallet, what: Bet) {
  const before = await w.has(what.coin.id)
  let t = Date.now()
  const p = await w.w.prepare(what)
  const tried = Date.now() - t
  t = Date.now()
  const done = await w.over(await w.w.pay(p))
  must(`it’s in (${JSON.stringify({ ...done, job: undefined })})`, done.state === 'done')
  const cost = spent(p.what as Bet, done.end)
  log(
    'U',
    `${BigInt(what.puts) / ONE} dollars on ${what.side} for ${Number(cost) / 1e7} ${what.coin.code}, tried in ${tried} ms, in after ${((Date.now() - t) / 1000).toFixed(1)} s`,
    done.end?.hash,
  )
  await pause(2_000)
  must('just that much is gone', (await w.has(what.coin.id)) === before - cost)
  const row = (await readHistory(net, w.owner)).rows.find((r) => r.hash === done.end?.hash)
  must(
    `its row says so (${JSON.stringify(row)})`,
    row?.kind === 'bet' && row.round?.name === roundName(round) && row.round.side === what.side,
  )
}

// Ada pays with Lumens, twice. Ben has dollars, and puts them on the other side.
await bets(ada, wants('up', 3n, xlm, 400n * ONE))
await bets(ada, wants('up', 2n, xlm, 400n * ONE))
{
  const p = await ben.w.route({ give: 'native', get: usd.id, units: 20n * ONE, exactly: true })
  must('dollars can be bought', !!p)
  const swap = await ben.w.prepare({
    ...{ kind: 'swap', coin: xlm, into: usd, amount: String(800n * ONE), moves: 100 },
    ...{ gets: String(20n * ONE), least: '0', route: '', costs: '0' },
  })
  must('ben has dollars', (await ben.over(await ben.w.pay(swap))).state === 'done')
}
await bets(ben, wants('down', 7n, usd, 7n * ONE))

const [pot] = await readPots(net, [round])
must(`the pot holds both sides (${pot?.up} ${pot?.down})`, pot?.up === 5n * ONE && pot.down === 7n * ONE)
const mine = await readMine(net, ada)
must('ada’s wallet finds hers by itself', mine.rounds.length === 1 && mine.rounds[0]?.stake.up === 5n * ONE)

// More than one person may put in.
const much = await ben.w
  .prepare(wants('down', ROUND.most.testnet / ONE + 1n, usd, 7n * ONE))
  .catch((e) => e.reason?.code ?? `${e.stack} ${e.cause}`)
must(`too much says so (${JSON.stringify(much)})`, much === 'round-most' || much === 'too-little')

// Said yes to in time, and carried too late: the round is refused by Stellar's clock, and nothing is gone.
const late = await ben.w.prepare(wants('down', 1n, usd, ONE))
log('U', 'waiting until it closes')
await until(closesAt(round) + 6)
const had = await ben.has(usd.id)
const refused = await ben.over(await ben.w.pay(late))
must(`too late says so (${whyFailed(refused)})`, whyFailed(refused) === 'round-closed')
must('and nothing is gone', (await ben.has(usd.id)) === had)

log('U', 'waiting until it’s over')
await until(endsAt(round) + 20)
const [a, b] = await Promise.all([ada.has(usd.id), ben.has(usd.id)])
let paid: Awaited<ReturnType<typeof anybody>> | undefined
for (let i = 0; !paid && i < 40; i++) {
  paid = await anybody(roundCalls(at).pay(round, [ada.guard, ben.guard])).catch(() => undefined)
  if (!paid) await pause(3_000)
}
must('a stranger paid everybody', !!paid)
log('U', `paid ${Math.round(seconds() - endsAt(round))} s after the end`, paid?.hash)
await pause(2_000)
const [end] = await readPots(net, [round])
const went = end?.went
log('U', `${end?.from} to ${end?.to}: ${went}`)
must('it ended', !!went)
const whole = { up: 5n * ONE, down: 7n * ONE }
const [got, bens] = [(await ada.has(usd.id)) - a, (await ben.has(usd.id)) - b]
must(
  `ada got what the page would say (${got})`,
  got === paidFor(whole, { up: 5n * ONE, down: 0n }, went ?? 'back'),
)
must(`and ben (${bens})`, bens === paidFor(whole, { up: 0n, down: 7n * ONE }, went ?? 'back'))
if (went === 'up' || went === 'down')
  must('the winner shares the rest', gets(whole, whole[went], went) > whole[went] && whole[other(went)] > 0n)
must('nothing of ada’s is left there', (await readMine(net, ada)).rounds.length === 0)
const won = went === 'up' ? ada : ben
// Our own server may have paid them first. Whoever it was, there's one row for it, and none for whoever came too late.
const { rows } = await readHistory(net, won.owner)
const row = rows.find((r) => r.kind === 'paid-out')
must(`the winner’s row says so (${JSON.stringify(row)})`, row?.round?.name === roundName(round))
must('and nothing else does', !rows.some((r) => r.kind === 'app'))
log('U', 'all of it holds')
process.exit(0)
