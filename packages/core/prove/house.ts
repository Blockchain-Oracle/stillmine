/** A server of our own for a proof, with its own account and its own records, so it can be killed at the worst moment. */
import { type ChildProcess, spawn } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { Keypair } from '@stellar/stellar-sdk'
import { ourServer } from '../src/server/index.ts'

const pause = (ms: number) => new Promise((d) => setTimeout(d, ms))
const api = join(import.meta.dirname, '../../../apps/api')

export function house(port: number, more: Record<string, string> = {}) {
  const url = `http://localhost:${port}`
  const env = {
    ...process.env,
    PORT: String(port),
    DATA: join(mkdtempSync(join(tmpdir(), 'stillmine-')), 'proof.db'),
    TESTNET_SECRET: Keypair.random().secret(),
    // A proof has no use for the public lists, and whoever keeps them shouldn't pay for it.
    GATHER: 'off',
    ...more,
  }
  const server = ourServer(url)
  let child: ChildProcess | undefined
  /** No goodbye: what a power cut does. */
  const kill = () => child?.kill('SIGKILL')
  process.on('exit', kill)
  return {
    url,
    server,
    kill,
    /** Every transaction it sent for a guard since then, oldest first: the ones a quantum-safe key said yes to. */
    sent(guard: string, since: number) {
      const db = new DatabaseSync(env.DATA, { readOnly: true })
      const all = db
        .prepare(
          "select hash from jobs where guard = ? and made >= ? and state in ('happened', 'ended') order by made",
        )
        .all(guard, since) as { hash: string }[]
      db.close()
      return all.map((j) => j.hash)
    },
    async up() {
      child = spawn(process.execPath, ['src/index.ts'], {
        cwd: api,
        env,
        stdio: process.env.LOUD ? 'inherit' : 'ignore',
      })
      while (!(await server.ready().catch(() => ({ testnet: false }))).testnet) await pause(200)
    },
  }
}
