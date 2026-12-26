/**
 * The way out for the day we aren't there, on testnet: a wallet with money lent and a loan against its XLM, our server
 * gone, and nothing left but its 24 backup words. They're typed into the real tool, as a person would. It's stopped
 * before the handover, dies in the middle of it, and loses its window right after. The paper they wrote the first time
 * has to stay right all along, and in the end everything is at another ordinary address of theirs. `pnpm prove:leave`
 */
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { Account, Asset, type Keypair, Operation, TransactionBuilder } from '@stellar/stellar-sdk'
import { coinContract, readAccount, send } from '../src/chain/index.ts'
import { address, i128, list, struct, u32 } from '../src/chain/value.ts'
import { LEND } from '../src/config/index.ts'
import { hasAny, readPool } from '../src/earn/index.ts'
import type { Action, Earn } from '../src/flow/index.ts'
import { isRunning } from '../src/flow/index.ts'
import { newWords } from '../src/keys/words.ts'
import { readAccount as holds } from '../src/read/index.ts'
import { device } from './device.ts'
import { house } from './house.ts'
import { fund, log, must, net, ONE, stellar } from './kit.ts'

const own = house(Number(process.env.PORT ?? 8833))
const pause = (ms: number) => new Promise((d) => setTimeout(d, ms))
const { pool, borrows } = LEND.testnet
const [xlm, usd] = [
  { id: 'native', code: 'XLM' },
  { id: borrows, code: 'USDC' },
]
async function does(key: Keypair, operation: ReturnType<typeof Operation.payment>, contract = false) {
  const { sequence } = await readAccount(stellar, key.publicKey())
  const t = new TransactionBuilder(new Account(key.publicKey(), sequence.toString()), {
    ...{ fee: '1000000', networkPassphrase: net.passphrase },
  })
    .addOperation(operation)
    .setTimeout(60)
    .build()
  const ready = contract ? await stellar.ask((s) => s.prepareTransaction(t)) : t
  ready.sign(key)
  return send(stellar, ready)
}

const [bank, lender, safe] = await Promise.all([fund(), fund(), fund(), own.up()])
await does(safe, Operation.changeTrust({ asset: new Asset(...(borrows.split(':') as [string, string])) }))
const me = device(own.server, own.url)
await me.w.start()
await me.w.create('testnet')
await me.w.confirmKey()
const { owner = '', guard = '' } = me.w.get().wallet ?? {}
await does(bank, Operation.payment({ destination: owner, asset: Asset.native(), amount: '1000' }))
await me.w.change({ kind: 'coin', coin: usd.id })
{
  const ask = (coin: string, units: bigint, request: number) =>
    struct({
      address: address(coinContract(coin, net.passphrase)),
      ...{ amount: i128(units), request_type: u32(request) },
    })
  const by = address(lender.publicKey())
  const args = [by, by, address(owner), list([ask('native', 1_000n * ONE, 2), ask(borrows, 20n * ONE, 4)])]
  await does(lender, Operation.invokeContractFunction({ contract: pool, function: 'submit', args }), true)
}
const now = (id: string) => me.w.get().actions.find((a) => a.id === id) as Action
async function earns(what: Omit<Earn, 'kind'>) {
  const id = await me.w.pay(await me.w.prepare({ kind: 'earn', ...what }))
  while (isRunning(now(id))) await pause(100)
  must(`${what.does} (${JSON.stringify(now(id).no)})`, now(id).state === 'done')
  await pause(4_000)
}
await earns({
  ...{ does: 'borrow', coin: usd, amount: `${50n * ONE}` },
  down: { coin: xlm, amount: `${400n * ONE}` },
})
await earns({ does: 'lend', coin: usd, amount: `${60n * ONE}` })
const words = newWords()
await me.w.saveWords(words)
log(
  'L',
  'a wallet with 60 dollars lent, 50 owed and 400 XLM behind them, and its backup words written down',
  owner,
)
own.kill()
await pause(500)
must(
  'our server is gone',
  await fetch(own.url).then(
    () => false,
    () => true,
  ),
)

/** In place of an answer: Ctrl+C, and the window closed. */
const [STOPS, CLOSES] = ['^C', '^D']
/** Types what each question asks for. The new words are read off its screen, as a person would. `dies`: pulled out there. */
async function run(answers: [when: RegExp, type: (said: string) => string][], dies?: RegExp) {
  const tool = spawn(process.execPath, [join(import.meta.dirname, '../tools/leave.ts'), 'testnet'])
  const t = Date.now()
  let [said, read] = ['', 0]
  tool.stderr.on('data', (d) => process.stderr.write(d))
  tool.stdout.on('data', (d) => {
    said += d
    if (process.env.SHOW) process.stdout.write(String(d).replace(/^ ?\d+ [a-z]+.*$/gm, '  (words)'))
    if (dies?.test(said)) return void tool.kill('SIGKILL')
    if (!said.endsWith('> ') || said.length === read) return
    const question = said.slice(read)
    read = said.length
    const found = answers.find(([when]) => when.test(question))
    must(`it knows what to type for: ${question.trim().split('\n').at(-2)}`, !!found)
    const answer = found?.[1](question)
    if (answer === STOPS) tool.kill('SIGINT')
    else if (answer === CLOSES) tool.stdin.end()
    else tool.stdin.write(`${answer}\n`)
  })
  const code = await new Promise((done) => tool.on('close', done))
  log('L', `the tool ended with ${code} after ${((Date.now() - t) / 1000).toFixed(0)} s`)
  must('it never shows the backup words', !said.includes(words.split(' ').slice(0, 3).join(' ')))
  return { said, code }
}
const wrong = words.split(' ').reverse().join(' ')
const no = await run([[/backup words from/, () => wrong]])
must('words in the wrong order change nothing', no.code === 1 && /Nothing was changed/.test(no.said))
const other = await run([[/backup words from/, () => newWords()]])
must('words of no wallet change nothing', other.code === 1 && /No wallet opens/.test(other.said))

/** The 24 new words on its screen, if there are any. */
const shown = (said: string) => {
  const rows = said.split('\n').filter((l) => /^ ?\d+ [a-z]+ +\d+ /.test(l))
  return rows.flatMap((l) => l.match(/[a-z]+/g) ?? []).join(' ')
}
let paper: string[] = []
const types = (handover: string): Parameters<typeof run>[0] => [
  [/backup words from/, () => words],
  [
    /Word \d+\?\n> $/,
    (q) => {
      if (shown(q)) paper = shown(q).split(' ')
      return paper[Number(/Word (\d+)\?/.exec(q)?.[1]) - 1] ?? ''
    },
  ],
  [/Type LEAVE/, () => handover],
]
const stopped = await run(types(STOPS))
console.log(stopped.said.replace(/^ ?\d+ [a-z]+.*$/gm, '  (words)'))
const first = paper.join(' ')
must('stopped before the handover, it says the address is still theirs', /still yours/.test(stopped.said))
must(
  'and so it is',
  !(await holds(net, owner)).coins.some((c) => c.id === 'native' && Number(c.amount) < 400),
)

const died = await run(types('LEAVE'), /Handing it over/)
must('it died while handing over', died.code === null && shown(died.said) === first)

const closed = await run([...types('LEAVE'), [/another address of yours/, () => CLOSES]])
must('the new words never change', shown(closed.said) === first)
must('it never says that nothing was changed', !/Nothing was changed/.test(closed.said))
must('it says which words open it now', /opens with your new words\. To send/.test(closed.said))

const out = await run([
  [/backup words from/, () => words],
  [/another address of yours/, () => safe.publicKey()],
  [/Type SEND/, () => 'SEND'],
])
console.log(out.said.replace(/^ ?\d+ [a-z]+.*$/gm, '  (words)'))
must('it knows that the address has left, and shows the same words again', shown(out.said) === first)
must('it says it’s done', out.code === 0 && /All of it is sent/.test(out.said))

const [there, here, left] = await Promise.all([
  holds(net, safe.publicKey()),
  holds(net, owner),
  readPool(net, guard),
])
const has = (a: typeof here, id: string) => Number(a.coins.find((c) => c.id === id)?.amount ?? 0)
must('nothing is left in the pool', !hasAny(left))
must('the old key is still off', !here.oldKey)
must(`the dollars came along (${has(there, usd.id)})`, has(there, usd.id) > 19.9 && has(here, usd.id) === 0)
must(`and the XLM (${has(there, 'native')})`, has(there, 'native') > 10_990 && has(here, 'native') < 5)
log('L', `${has(here, 'native')} XLM stays behind, and everything else is at their other address`)
process.exit(0)
