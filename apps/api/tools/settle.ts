/**
 * `pnpm settle`: ends every round of Up or Down that's over and sends everybody their money, for a day when our server
 * doesn't. It asks Stellar only. The contract lets anybody do this, and it only ever pays those who bet, so whoever runs
 * it can't take anything. `pnpm settle mainnet` or `pnpm settle testnet` says which network.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { Keypair, Operation } from '@stellar/stellar-sdk'
import { connect, readAccount } from '@stillmine/core/chain'
import { FIRST_NETWORK, NETWORKS, type NetworkId, ROUND, ROUNDS } from '@stillmine/core/config'
import { showUnits } from '@stillmine/core/money'
import { roundCalls, roundName } from '@stillmine/core/rounds'
import { reading } from '../src/rounds/read.ts'
import { Table } from '../src/rounds/table.ts'
import { Acts } from '../src/runner/account.ts'

const network = NETWORKS[(process.argv[2] ?? FIRST_NETWORK) as NetworkId]
const its = network && ROUNDS[network.id]
if (!its) {
  console.log('There are no rounds on that network.')
  process.exit(1)
}
const stellar = connect(network)
const WEEK = 7 * 86_400
/** What Stellar holds for the account that pays the fees, and enough for twenty people. */
const NEEDS = 20_000_000n

const table = new Table(network.id)
const read = reading(stellar, WEEK)
console.log('Reading the last week on Stellar …')
for (const h of (await read?.next())?.list ?? []) table.hear(h)
const due = table.due(Date.now() / 1_000)
const people = due.reduce((n, k) => n + k.people.size, 0)
if (!people) {
  console.log('Everybody has their money.')
  process.exit(0)
}
console.log(`${people} waiting, in ${due.length} ${due.length === 1 ? 'round' : 'rounds'}.`)

/** Pays Stellar's fee and nothing else. It's kept on this computer until what's left of it has gone back. */
const folder = join(homedir(), '.stillmine')
const file = join(folder, `settle-${network.id}`)
mkdirSync(folder, { recursive: true, mode: 0o700 })
try {
  // Only if there isn't one: the one that's there may still have money.
  writeFileSync(file, Keypair.random().secret(), { mode: 0o600, flag: 'wx' })
} catch (e) {
  if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
}
const payer = new Acts(stellar, Keypair.fromSecret(readFileSync(file, 'utf8').trim()))
const has = () =>
  readAccount(stellar, payer.address).then(
    ({ xlm }) => xlm,
    () => 0n,
  )
let back = ''
if (network.friendbot) await payer.collect(0)
else {
  const typed = createInterface({ input: process.stdin, output: process.stdout })
  back = (
    await typed.question('Your own Stellar address, for what’s left of the fees at the end:\n> ')
  ).trim()
  typed.close()
  // Known to be there before anything is sent to us, or it couldn't go back.
  await readAccount(stellar, back)
  if ((await has()) < NEEDS) console.log(`Send 2 XLM to ${payer.address} for Stellar’s fees. Waiting …`)
  while ((await has()) < NEEDS) await new Promise((r) => setTimeout(r, 4_000))
}

const { pay } = roundCalls(its.at)
let late = 0
for (const k of due) {
  const all = [...k.people.values()]
  for (let i = 0; i < all.length; i += ROUND.paid) {
    const some = all.slice(i, i + ROUND.paid)
    const sum = showUnits(
      some.reduce((n, b) => n + b.up + b.down, 0n),
      'en',
    )
    const what = `${roundName(k.round)}: ${some.length} ${some.length === 1 ? 'person' : 'people'}, ${sum} USDC put in`
    try {
      const { hash } = await payer.call(
        pay(
          k.round,
          some.map((b) => b.who),
        ),
      )
      console.log(`Paid ${what}. ${hash}`)
    } catch (e) {
      late += some.length
      console.log(`Not yet: ${what}. ${String((e as Error).message).slice(0, 160)}`)
    }
  }
}
if (back) await payer.do([Operation.accountMerge({ destination: back })])
rmSync(file)
console.log(late ? `${late} still waiting. Run this again in a minute.` : 'Everybody has their money.')
process.exit(late ? 1 : 0)
