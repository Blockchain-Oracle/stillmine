/**
 * Using this address on another site. The site asks, this device reads what it asks by itself, and says it in words. Only
 * then can it be approved, and the address is open for ten minutes at most to do it.
 */
import type { Keypair } from '@stellar/stellar-sdk'
import { readAccount, readSigner, type Stellar } from '../chain/stellar.ts'
import { hex } from '../chain/value.ts'
import { type Paper, readAsk, SiteStop } from './ask.ts'
import { type Called, nameCoins } from './coins.ts'
import { type Does, tryOut } from './dry.ts'
import { ready, type Sent, signed } from './sign.ts'

export interface Asked extends Omit<Paper, 'leaves' | 'arrives'>, Does {
  /** What a coin that isn't Stellar's own calls itself, by its contract. One that says nothing isn't in it. */
  coins: Record<string, Called>
  /** Somebody signed it for the number the address has now, and opening it uses that one up. They have to ask again. */
  twice?: true
}

/** What one of their servers says can be a few seconds behind the one that saw it open. */
const LOOKS = 8
/** The address's next number with this key on it, and Stellar's own time in seconds. */
async function standing(stellar: Stellar, owner: string, key: string) {
  for (let i = 0; i < LOOKS; i++) {
    const [its, last] = await Promise.all([
      readSigner(stellar, owner, key),
      stellar.ask((s) => s.getLatestLedger()),
    ])
    const now = Number(last.closeTime) || Math.floor(Date.now() / 1_000)
    if (its.on) return { owner, number: its.sequence + 1n, block: its.block, now }
    await new Promise((done) => setTimeout(done, 1_000))
  }
  throw new Error('It isn’t open')
}

/** For a paper nobody may change: whether opening the address makes it worthless. One that is already is refused. */
async function outdated(stellar: Stellar, { t }: Paper, owner: string) {
  const { sequence, signers } = await readAccount(stellar, owner)
  const open = signers.some((s) => s.kind === 'key' && s.weight > 0)
  const fits = BigInt(t.sequence) === sequence + 1n
  if (!fits && open) throw new SiteStop('again', 'number')
  return !open
}

/** Everything a person has to know about it before they say yes. Throws a `SiteStop` for what we never sign. */
export async function lookAt(
  stellar: Stellar,
  envelope: string,
  p: { owner: string; guard: string },
): Promise<Asked> {
  const paper = readAsk(envelope, { ...p, passphrase: stellar.network.passphrase })
  const [does, twice] = await Promise.all([
    tryOut(stellar, paper, p.owner),
    paper.fixed && paper.t.source === p.owner ? outdated(stellar, paper, p.owner) : false,
  ])
  const coins = await nameCoins(stellar, [...does.leaves, ...does.arrives, ...does.others])
  // Nobody can say how much of it would leave.
  if (does.leaves.some((m) => m.coin.startsWith('C') && !m.coin.includes(':') && !m.item && !coins[m.coin]))
    throw new SiteStop('unreadable', 'a coin without a name')
  return { ...paper, ...does, coins, ...(twice && { twice }) }
}

export interface Given extends Sent {
  /** For the site, or for us to send. */
  envelope: string
}
/** Signs exactly the steps that were shown. The address has to be open already. `soon`: we send it, right after this. */
export async function giveYes(
  stellar: Stellar,
  asked: Asked,
  owner: string,
  pair: Keypair,
  soon = false,
): Promise<Given> {
  const key = hex(pair.rawPublicKey())
  const stands = await standing(stellar, owner, key)
  const t = signed(ready(asked, { ...stands, soon }), pair)
  const until = Number(t.timeBounds?.maxTime ?? 0)
  return { envelope: t.toXdr(), hash: hex(t.hash()), until, key, block: stands.block }
}

export * from './ask.ts'
export type { Called } from './coins.ts'
export type { Does } from './dry.ts'
export * from './sign.ts'
