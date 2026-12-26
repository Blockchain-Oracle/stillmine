/**
 * Our server's own key on the test network, made the first time it's started on somebody's computer. It then gets its
 * own test coins. The main network never gets one here: without a key there, the server doesn't touch it.
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { Keypair } from '@stellar/stellar-sdk'

const FILE = new URL('../.env', import.meta.url)
const written = existsSync(FILE) ? readFileSync(FILE, 'utf8') : ''
if (!process.env.TESTNET_SECRET && !/^TESTNET_SECRET=S/m.test(written)) {
  const line = `${written && !written.endsWith('\n') ? '\n' : ''}TESTNET_SECRET=${Keypair.random().secret()}\n`
  appendFileSync(FILE, line, { mode: 0o600 })
  console.log('Made a key for this server, for the test network only. It’s in apps/api/.env')
}
