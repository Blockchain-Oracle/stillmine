/**
 * A long history on testnet, read to its first day. Ten strangers each pay one address a hundred times, and one closes
 * its account into it. Two devices must read the same rows, none missing and none twice. `pnpm prove:read`, a
 * minute.
 */
import { Account, Asset, type Keypair, Operation, TransactionBuilder, type xdr } from '@stellar/stellar-sdk'
import { readAccount, send } from '../src/chain/index.ts'
import { fromUnits, toUnits } from '../src/money.ts'
import { type History, readHistory } from '../src/read/home.ts'
import { fund, log, must, net, stellar } from './kit.ts'

const PAYERS = 10
const EACH = 100

const [me, closing, ...payers] = await Promise.all(Array.from({ length: PAYERS + 2 }, () => fund()))
if (!me || !closing) throw new Error('No money')
const mine = me.publicKey()
log('R', 'the address', mine)

async function act(from: Keypair, operations: xdr.Operation[]) {
  const { sequence } = await readAccount(stellar, from.publicKey())
  const t = new TransactionBuilder(new Account(from.publicKey(), sequence.toString()), {
    fee: '10000',
    networkPassphrase: net.passphrase,
  }).setTimeout(90)
  for (const o of operations) t.addOperation(o)
  const built = t.build()
  built.sign(from)
  return send(stellar, built)
}

// Every amount is its own number, so one missing or doubled can't hide in the sum.
const amounts = Array.from({ length: PAYERS * EACH }, (_, n) => fromUnits(BigInt(n + 1)))
// In pairs: a block has room for a few hundred payments, and more at once would bid against each other.
for (let i = 0; i < PAYERS; i += 2)
  await Promise.all(
    [i, i + 1].map((n) =>
      act(
        payers[n] as Keypair,
        amounts
          .slice(n * EACH, (n + 1) * EACH)
          .map((amount) => Operation.payment({ destination: mine, asset: Asset.native(), amount })),
      ),
    ),
  )
await act(closing, [Operation.accountMerge({ destination: mine })])
log('R', `${amounts.length} payments and one closed account`)
// Stellar's public history follows a few seconds behind the block.
for (let i = 0; i < 20; i++) {
  const { rows } = await readHistory(net, mine)
  if (rows.length) break
  await new Promise((d) => setTimeout(d, 1_000))
}

async function all() {
  const rows: History['rows'] = []
  const took: number[] = []
  let more: string | undefined
  do {
    const at = Date.now()
    const page: History = await readHistory(net, mine, more)
    took.push(Date.now() - at)
    rows.push(...page.rows)
    more = page.more
  } while (more)
  return { rows, took }
}
const [one, two] = [await all(), await all()]
const slowest = Math.max(...one.took, ...two.took)
log('R', `${one.rows.length} rows in ${one.took.length} pages, the slowest ${slowest} ms`)
must('two devices read the same', JSON.stringify(one.rows) === JSON.stringify(two.rows))
must('no row twice', new Set(one.rows.map((r) => r.id)).size === one.rows.length)
const paid = one.rows.filter((r) => r.kind === 'received' && payers.some((p) => p.publicKey() === r.who))
must('every payment is there once', paid.length === amounts.length)
const sum = paid.reduce((n, r) => n + toUnits(r.amount ?? '0'), 0n)
must('and adds up', sum === amounts.reduce((n, a) => n + toUnits(a), 0n))
const closed = one.rows.filter((r) => r.who === closing.publicKey())
must(
  'the closed account is one row, with its money',
  closed.length === 1 && Number(closed[0]?.amount) > 9_999,
)
must('the first row ever is the opening', one.rows.at(-1)?.kind === 'opened')
process.exit(0)
