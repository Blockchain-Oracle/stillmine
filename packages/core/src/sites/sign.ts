/**
 * The yes to a site's paper. Opening the address moved its number on, so the paper is moved along with it. Every step in
 * it stays as it was read and shown. Then it's signed with the weak key, and followed until Stellar has decided.
 */
import { type Keypair, Transaction, xdr } from '@stellar/stellar-sdk'
import { readSigner, type Stellar } from '../chain/stellar.ts'
import { SITES } from '../config/index.ts'
import { get } from '../read/index.ts'
import { type Paper, SiteStop } from './ask.ts'

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
const PACE = 1_000

/** Seconds a paper nobody may change needs at least, to be worth signing. */
const LEFT = 15

/**
 * As it can land now. `number`: the address's next one. `now`: Stellar's own time in seconds, as this device's clock may
 * be wrong. `soon`: we send it at once, so it needs no longer than that. One that somebody else signed too can't be
 * moved, so the site has to make it again.
 */
export function ready(
  { t, fixed }: Pick<Paper, 't' | 'fixed'>,
  p: { owner: string; number: bigint; now: number; soon?: boolean },
) {
  const max = Number(t.timeBounds?.maxTime ?? 0)
  if (fixed) {
    if (t.source === p.owner && BigInt(t.sequence) !== p.number) throw new SiteStop('again', 'number')
    if (max && max < p.now + LEFT) throw new SiteStop('again', 'time')
    return t
  }
  const late = p.soon || (max > 0 && max < p.now + SITES.lands)
  if (BigInt(t.sequence) === p.number && !late) return t
  const { tx } = t.toEnvelope().value as { tx: xdr.Transaction }
  const until = BigInt(late ? p.now + SITES.lands : max)
  const times = new xdr.TimeBounds({ minTime: BigInt(t.timeBounds?.minTime ?? 0), maxTime: until })
  const { cond } = tx
  const again = new xdr.Transaction({
    ...tx,
    seqNum: p.number,
    cond:
      cond.type === 'precondV2'
        ? xdr.Preconditions.precondV2(new xdr.PreconditionsV2({ ...cond.value, timeBounds: times }))
        : xdr.Preconditions.precondTime(times),
  })
  return new Transaction(
    xdr.TransactionEnvelope.envelopeTypeTx(
      new xdr.TransactionV1Envelope({ tx: again, signatures: [] }),
    ).toXdr('base64'),
    t.networkPassphrase,
  )
}

/** Signed, beside any signature that's on it already. */
export function signed(t: Transaction, key: Keypair): Transaction {
  const out = new Transaction(t.toXdr(), t.networkPassphrase)
  out.sign(key)
  return out
}

/**
 * Sends it ourselves, for a site that leaves that to the wallet. `false`: Stellar refused it there and then, and no other
 * server of theirs was ever asked. One that didn't answer may have passed it on, and then a refusal says nothing.
 */
export async function sendIt(stellar: Stellar, envelope: string): Promise<boolean> {
  const t = new Transaction(envelope, stellar.network.passphrase)
  let unsure = false
  for (let i = 0; ; i++) {
    let asked = 0
    const { status } = await stellar.ask((s) => {
      asked++
      return s.sendTransaction(t)
    })
    unsure ||= asked > 1
    if (status !== 'TRY_AGAIN_LATER') return status !== 'ERROR' || unsure
    if (i >= 10) throw new Error('Stellar is busy')
    await wait(PACE)
  }
}

/** What has to be known about a paper to say how it ended. */
export interface Sent {
  hash: string
  /** Stellar's time after which it can't land anymore. Zero if it says none. */
  until: number
  /** The key it's signed with, and a block in which that could still sign. */
  key: string
  block: number
}
/** `over`: it can't land anymore, and it never did. */
export type Came = 'landed' | 'failed' | 'over'

/**
 * One look at how it stands. Nothing while it still could land, or while nobody can say. It can't anymore once its time
 * is up, or once its key is off the address. Both only count together with a "not there" from the same block or later.
 */
export async function look(stellar: Stellar, owner: string, p: Sent): Promise<Came | undefined> {
  const [seen, its] = await Promise.all([
    stellar.ask((s) => s.getTransaction(p.hash)),
    readSigner(stellar, owner, p.key).catch(() => undefined),
  ])
  if (seen.status === 'SUCCESS') return 'landed'
  if (seen.status === 'FAILED') return 'failed'
  const late = !!p.until && Number(seen.latestLedgerCloseTime) > p.until
  const off = !!its && !its.on && its.block > p.block && seen.latestLedger >= its.block
  if (!late && !off) return undefined
  // They only remember some days. One from before that may well have landed, and the public record knows.
  if (seen.oldestLedger <= p.block) return 'over'
  const r = await get(`${stellar.network.horizon}/transactions/${p.hash}`)
  if (r.status === 404) return 'over'
  if (!r.ok) return undefined
  return ((await r.json()) as { successful?: boolean }).successful ? 'landed' : 'failed'
}

/** After this long a site that has its yes should have sent it. It's looked at less often from then on. */
const MOST = 90_000
/** Goes on until Stellar has decided, which is when the address closes at the latest. `slow`: it takes long. */
export async function follow(
  stellar: Stellar,
  owner: string,
  p: Sent,
  { slow, signal }: { slow?: () => void; signal?: AbortSignal } = {},
): Promise<Came | undefined> {
  const end = Date.now() + MOST
  for (let told = false; !signal?.aborted; await wait(told ? 5 * PACE : PACE)) {
    const came = await look(stellar, owner, p).catch(() => undefined)
    if (came) return came
    if (told || Date.now() < end) continue
    told = true
    slow?.()
  }
  return undefined
}
