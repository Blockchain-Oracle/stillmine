/**
 * Dollars leaving Solana, on a Solana that runs on this computer with Circle's real programs copied into it. The public
 * test network gives out no fees to pay with, so this is as far as it goes without anybody's help: the paper is signed,
 * taken and carried out, and our server's way of finding it finds it. Circle itself never hears of it.
 */
import { Keypair } from '@stellar/stellar-sdk'
import { bringFromSolana, markOf } from '../src/across/bring-solana.ts'
import { holdsThere, leftWith, readPaper, recordOf, whose } from '../src/across/from-solana.ts'
import { inLetters } from '../src/across/letters.ts'
import type { SolWallet } from '../src/across/standard.ts'
import { log, must } from './kit.ts'
import { localSolana } from './local-solana.ts'

const key = Keypair.random()
const by = inLetters(key.rawPublicKey())
await localSolana(by)
const owner = Keypair.random().publicKey()
const units = 1_000_000n
const wallet: SolWallet = {
  accounts: () => [by],
  sign: async (_, whole) => {
    const it = readPaper(whole)
    if (!it) throw new Error('Not a paper')
    return it.with(it.who.indexOf(by), key.sign(it.words))
  },
}
const bring = (id: string, n = units) =>
  bringFromSolana({
    ...{ network: 'testnet', wallet, way: { quick: false, most: 0n }, on: () => {} },
    say: { id, owner, guard: '', from: 'solana', by, units: String(n) },
    announce: async () => ({ ok: true }),
  })
const newId = () => Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('hex')

const before = await holdsThere('testnet', by)
log('S', `${by} has ${Number(before.units) / 1e6} dollars and ${Number(before.fuel) / 1e9} SOL`)
must('it’s a person’s', (await whose('testnet', by)).is === 'person')
must(
  'somebody new is new, and needs an account',
  (await whose('testnet', inLetters(Keypair.random().rawPublicKey()))).opens === true,
)

const id = newId()
let t = Date.now()
const hash = await bring(id)
log('S', `left in ${Date.now() - t} ms`, hash)
const after = await holdsThere('testnet', by)
must('exactly that much left', before.units - after.units === units)
// This one still has Solana's older prices for an account: the real networks ask about a third of that.
log('S', `it cost ${Number(before.fuel - after.fuel) / 1e9} SOL`)
const left = await leftWith('testnet', markOf(id))
must(
  'Circle’s own words say whose it is',
  left?.to === owner && left.by === by && left.units === units && !left.quick,
)
must('and its record is the one we were given', (await recordOf('testnet', markOf(id))) === hash)

// The same number again: another window, or our server after a restart. It can't happen twice.
const twice = await bring(id).then(
  () => 'went',
  (e: { why?: string }) => e.why,
)
log('S', 'a second try with the same number:', twice)
must('it left only once', (await holdsThere('testnet', by)).units === after.units)

// More than they have, and nobody is asked for it.
const more = await bring(newId(), after.units + 1n).catch((e: { why?: string }) => e.why)
must('too much is refused before it’s shown', more === 'other')
t = Date.now()
await bring(newId())
log('S', `another one, with a number of its own, in ${Date.now() - t} ms`)
log('S', 'all of it holds')
process.exit(0)
