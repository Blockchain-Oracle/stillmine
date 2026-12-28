/**
 * What's on an address right now, read from Stellar's ledger itself, for when the public account service is down. The
 * switch can't be waiting for somebody else's server. Nothing is guessed: what this can't be sure of, it doesn't say,
 * and then the screen offers to look again.
 */
import { StrKey, xdr } from '@stellar/stellar-sdk'
import type { Stellar } from '../chain/stellar.ts'
import { fromUnits } from '../money.ts'
import { get, ReadError } from '../read/index.ts'
import { promisesOf, wholeOf } from '../read/ledger.ts'
import type { Now, RawWaiting, When } from './look.ts'

/** All of what an address ever did or was given is read, up to this many pages. A busier one has to look again later. */
const [PAGES, ROWS] = [25, 200]
/** Stellar's node answers about this many at once. */
const AT_ONCE = 150

/** `clawback` on one coin somebody holds, in the ledger's own numbers. */
const TAKES_BACK = 4

interface Sent {
  type: string
  paging_token: string
  balance_id?: string
  asset?: string
  amount?: string
  predicate?: When
}

export async function nowFromLedger(
  stellar: Stellar,
  owner: string,
  signal?: AbortSignal,
): Promise<Now | undefined> {
  const [all, did, had] = await Promise.all([
    wholeOf(stellar, owner, signal),
    history<object & { paging_token: string }>(stellar, owner, 'operations', signal),
    history<Sent>(stellar, owner, 'effects', signal),
  ])
  if (!all?.account || !did || !had) return undefined
  const a = all.account
  const [master = 0, low = 0, medium = 0, high = 0] = a.thresholds.toBytes()
  const { sponsoring, sponsored } = promisesOf(a)
  return {
    raw: {
      sequence: String(a.seqNum),
      ...{ subentry_count: a.numSubEntries, num_sponsoring: sponsoring, num_sponsored: sponsored },
      thresholds: { low_threshold: low, med_threshold: medium, high_threshold: high },
      signers: [{ key: owner, weight: master, type: 'ed25519_public_key' }, ...a.signers.map(signerOf)],
      balances: [
        { asset_type: 'native', balance: fromUnits(a.balance) },
        ...all.lines.map(({ code, issuer, line }) => ({
          ...{ asset_type: 'credit', asset_code: code, asset_issuer: issuer },
          balance: fromUnits(line.balance),
          is_clawback_enabled: (line.flags & TAKES_BACK) > 0,
        })),
      ],
    },
    // Every thing Stellar counts here was found, and none of them was an offer.
    offers: [],
    // Whoever makes a coin has sent it, sold it or said who may hold it. All of those name the maker.
    makes: did.some((o) => new RegExp(`(issuer":"|:)${owner}"`).test(JSON.stringify(o))),
    waiting: await stillThere(stellar, had),
    // Only the account service knows this. The screen says that it might.
    signsFor: undefined,
  }
}

const signerOf = ({ key, weight }: xdr.Signer) =>
  key.type === 'signerKeyTypeEd25519'
    ? { key: StrKey.encodeEd25519PublicKey(key.value.toBytes()), weight, type: 'ed25519_public_key' }
    : { key: key.type, weight, type: key.type === 'signerKeyTypePreAuthTx' ? 'preauth_tx' : 'other' }

async function history<T extends { paging_token: string }>(
  { network }: Stellar,
  owner: string,
  of: 'operations' | 'effects',
  signal?: AbortSignal,
): Promise<T[] | undefined> {
  const all: T[] = []
  for (let page = 0, from = ''; page < PAGES; page++) {
    const url = `${network.horizon}/accounts/${owner}/${of}?order=desc&limit=${ROWS}${from}`
    const r = await get(url, signal)
    if (!r.ok) throw new ReadError('busy', `HTTP ${r.status}`)
    const { records } = ((await r.json()) as { _embedded: { records: T[] } })._embedded
    all.push(...records)
    if (records.length < ROWS) return all
    from = `&cursor=${records.at(-1)?.paging_token}`
  }
  return undefined
}

/** Money it was sent to pick up is written down when it's sent. The ledger says which of it is still there. */
async function stillThere(stellar: Stellar, had: Sent[]): Promise<RawWaiting[]> {
  const sent = had.filter((e) => e.type === 'claimable_balance_claimant_created' && e.balance_id)
  const out: RawWaiting[] = []
  for (let i = 0; i < sent.length; i += AT_ONCE) {
    const some = sent.slice(i, i + AT_ONCE)
    const { entries } = await stellar.ask((s) =>
      s.getLedgerEntries(
        ...some.map((e) =>
          xdr.LedgerKey.claimableBalance(
            new xdr.LedgerKeyClaimableBalance({
              balanceId: xdr.ClaimableBalanceId.fromXdr(e.balance_id as string, 'hex'),
            }),
          ),
        ),
      ),
    )
    const there = new Set(
      entries.flatMap(({ val }) =>
        val.type === 'claimableBalance' ? [val.value.balanceId.toXdr('hex')] : [],
      ),
    )
    for (const e of some)
      if (there.has(e.balance_id as string))
        out.push({
          ...{ id: e.balance_id as string, asset: e.asset ?? '', amount: e.amount ?? '0' },
          predicate: e.predicate ?? {},
        })
  }
  return out
}
