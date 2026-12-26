/**
 * A Solana of our own, on this computer, with Circle's real programs copied into it. The public test network gives out
 * no fees to pay with. It needs `solana-test-validator`, which comes with Solana's own tools. Whoever `by` is gets 500
 * play dollars and some SOL. `node prove/local-solana.ts <address>` keeps one running, for a walk in a browser.
 */
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fromLetters, inLetters } from '../src/across/letters.ts'
import { accountFor, COINS, MONEY, ofProgram, WORDS } from '../src/across/solana.ts'
import { SOLANA } from '../src/config/others.ts'

export const LOCAL = 'http://127.0.0.1:8899'
const USDC = SOLANA.testnet.usdc
const bytesOf = (address: string) => {
  const bytes = fromLetters(address)
  if (!bytes) throw new Error(`Not an address on Solana: ${address}`)
  return bytes
}

export async function localSolana(by: string) {
  const dir = mkdtempSync(join(tmpdir(), 'stillmine-solana-'))
  // An account for coins, as the program that keeps them writes it down: the coin, the owner, how much, and in use.
  const account = Buffer.alloc(165)
  account.set(bytesOf(USDC), 0)
  account.set(bytesOf(by), 32)
  account.writeBigUInt64LE(500_000_000n, 64)
  account[108] = 1
  const at = inLetters(accountFor(by, USDC))
  const file = join(dir, 'dollars.json')
  const what = { lamports: 2_039_280, data: [account.toString('base64'), 'base64'], owner: COINS }
  writeFileSync(
    file,
    JSON.stringify({ pubkey: at, account: { ...what, executable: false, rentEpoch: 0, space: 165 } }),
  )
  const copied = [
    ofProgram(WORDS, 'message_transmitter'),
    ofProgram(MONEY, 'token_messenger'),
    ofProgram(MONEY, 'remote_token_messenger', '27'),
    ofProgram(MONEY, 'token_minter'),
    ofProgram(MONEY, 'local_token', bytesOf(USDC)),
  ].map((a) => inLetters(a))
  const child = spawn(
    'solana-test-validator',
    [
      ...['--ledger', join(dir, 'ledger'), '--quiet', '--rpc-port', '8899', '--url', 'devnet'],
      ...[MONEY, WORDS].flatMap((p) => ['--clone-upgradeable-program', p]),
      ...[USDC, ...copied].flatMap((a) => ['--clone', a]),
      ...['--account', at, file],
    ],
    { cwd: dir, stdio: 'ignore' },
  )
  const gone = new Promise<never>((_, no) => {
    child.on('error', no)
    child.on('exit', (code) => no(new Error(`The local Solana stopped (${code})`)))
  })
  gone.catch(() => {})
  process.on('exit', () => child.kill())
  SOLANA.testnet.rpc = [LOCAL]
  const there = async (method: string, ...params: unknown[]) => {
    const r = await fetch(LOCAL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    })
    return ((await r.json()) as { result?: { value?: unknown } }).result
  }
  const pause = () => new Promise((d) => setTimeout(d, 300))
  const until = async (ok: () => Promise<unknown>) => {
    while (!(await ok().catch(() => false))) await Promise.race([pause(), gone])
  }
  await until(async () => (await there('getHealth')) as unknown)
  await until(() => there('requestAirdrop', by, 5_000_000_000))
  await until(async () => (await there('getBalance', by, { commitment: 'confirmed' }))?.value)
}

if (import.meta.main) {
  await localSolana(process.argv[2] ?? '')
  console.log('ready on', LOCAL)
  process.on('SIGTERM', () => process.exit())
  process.on('SIGINT', () => process.exit())
}
