/**
 * The address anyone may try to rob, and the thief who tries. `make` opens a new one on testnet, protects it like any
 * brought-in address, and prints its old words, which we publish on purpose. Its new key stays on this computer.
 * Without `make`, the thief goes for the published one, and for one whose key still works.
 */
import { existsSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { generateMnemonic } from '@scure/bip39'
import { wordlist } from '@scure/bip39/wordlists/english.js'
import { Keypair } from '@stellar/stellar-sdk'
import { look, openedBy } from '../src/bring/index.ts'
import { secretsOf } from '../src/bring/keys.ts'
import { ROB_ME, USDC } from '../src/config/index.ts'
import { begin, finish, protectedNow } from '../src/make/index.ts'
import { rob } from '../src/rob/index.ts'
import { ourServer } from '../src/server/index.ts'
import { fund, log, must, net, Person, stellar } from './kit.ts'

const FILE = join(homedir(), '.stillmine/secrets/rob-me.json')
const keyOf = async (words: string) =>
  Keypair.fromRawEd25519Seed((await secretsOf(words, 1))[0] as Uint8Array<ArrayBuffer>)

if (process.argv[2] === 'make') {
  if (existsSync(FILE) && process.argv[3] !== 'again') throw new Error('There is one already')
  const words = generateMnemonic(wordlist, 128)
  const secret = crypto.getRandomValues(new Uint8Array(32))
  writeFileSync(
    FILE,
    JSON.stringify({ made: new Date(), words, passkey: Buffer.from(secret).toString('hex') }),
    {
      mode: 0o600,
    },
  )
  const owner = (await fund(await keyOf(words))).publicKey()
  const server = ourServer(process.env.API ?? 'http://localhost:8787')
  const me = new Person(secret)
  const keys = { signing: me.signing, sealing: me.sealing }
  const [opened] = await openedBy(net, { words })
  const found = await look(stellar, owner, { known: await server.permissions('testnet', owner) })
  must('nothing stops it', !found.stop)
  const making = begin(stellar, keys, Date.now(), {
    secret: opened?.secret as Uint8Array,
    coins: ['native', USDC.testnet],
    stays: [],
    leave: [],
  })
  await finish({ stellar, server, keys, making, step: (s) => log('make', s) })
  must('protected', await protectedNow(stellar, owner, making.guard))
  console.log(JSON.stringify({ owner, words }))
} else {
  const held = await rob(stellar, await keyOf(ROB_ME.words), (_, t) => log('thief', t))
  must('it was off', held.is === 'held')
  if (held.is === 'held')
    for (const t of held.tried) {
      log('thief', `${t.what}: ${t.answer}. Stellar said: ${t.said}`)
      must('refused', t.answer === 'refused')
    }
  const open = await rob(stellar, await fund(), () => must('nothing is tried', false))
  must('a key that works is left alone', open.is === 'key-on')
  const nobody = await rob(stellar, Keypair.random(), () => must('nothing is tried', false))
  must('an address nobody opened', nobody.is === 'not-opened')
  log('all', 'proved')
}
