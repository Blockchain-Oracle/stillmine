/** Money arriving, as Stellar itself announces it in the block, whoever sent it and however. */
import { Address, type rpc, scValToNative, xdr } from '@stellar/stellar-sdk'
import { coinContract } from '../chain/coin.ts'
import { connect, type Stellar } from '../chain/stellar.ts'
import { BRING, DEPOSIT_MEMO, type Network, OURS } from '../config/index.ts'

export interface Came {
  to: string
  from: string
  coin: string
  units: bigint
  hash: string
  block: number
  /** When it landed, by this device's clock, however wrong that is: Stellar's own clock says how long ago. */
  landed: number
  /** Stellar's deposit, put down by our server. Nobody's money to spend, so it's no news. */
  deposit?: true
}

const ANY = '*'
const word = (w: string) => xdr.ScVal.scvSymbol(w).toXdr('base64')
/** What to listen for: money for one address, or for everyone. A coin's own maker doesn't move it, it makes more. */
export function cameTo(who?: string): string[][] {
  const to = who ? new Address(who).toScVal().toXdr('base64') : ANY
  return [
    [word('transfer'), ANY, to, ANY],
    [word('mint'), to, ANY],
  ]
}

/** Anyone can write a contract that announces a transfer of "USDC". Only the coin's own contract counts. */
export function heard(
  e: rpc.Api.EventResponse,
  passphrase: string,
  /** The newest block's time. */
  latest = 0,
): Came | undefined {
  try {
    const [kind, ...rest] = e.topic.map((t) => String(scValToNative(t)))
    const coin = rest.at(-1) ?? ''
    const [from, to] = kind === 'mint' ? [coin.split(':')[1], rest[0]] : rest
    if (!from || !to || from === to || String(e.contractId) !== coinContract(coin, passphrase))
      return undefined
    // What was written with a payment comes along with it, in the same place as a number for who it's for.
    const value = scValToNative(e.value) as bigint | { amount: bigint; to_muxed_id?: unknown }
    const units = typeof value === 'bigint' ? value : value.amount
    // Anyone can move nothing from anyone to anyone.
    if (units <= 0n) return undefined
    const ago = latest ? Math.max(0, latest - Date.parse(e.ledgerClosedAt)) : 0
    const deposit =
      typeof value !== 'bigint' && value.to_muxed_id === DEPOSIT_MEMO && OURS.includes(from)
        ? { deposit: true as const }
        : {}
    return { to, from, coin, units, hash: e.txHash, block: e.ledger, landed: Date.now() - ago, ...deposit }
  } catch {
    return undefined
  }
}

const PAGE = 1_000
const PAGES = 5
/** One of the free servers on Mainnet refuses more blocks than this at once. */
const SPAN = 5_000

/** Everything that came to one address in these blocks. `whole`: false if somebody made too much noise to hear it all. */
async function cameBetween(stellar: Stellar, owner: string, first: number, end: number) {
  const filters = [{ type: 'contract' as const, topics: cameTo(owner) }]
  const all: Came[] = []
  let cursor: string | undefined
  for (let n = 0; n < PAGES; n++) {
    const page = await stellar.ask((s) =>
      s.getEvents(
        cursor
          ? { filters, cursor, limit: PAGE }
          : { filters, startLedger: first, endLedger: end, limit: PAGE },
      ),
    )
    const latest = Number(page.latestLedgerCloseTime) * 1_000 || 0
    for (const e of page.events) {
      const c = e.ledger < end ? heard(e, stellar.network.passphrase, latest) : undefined
      if (c?.to === owner) all.push(c)
    }
    if (page.events.length < PAGE || (page.events.at(-1)?.ledger ?? end) >= end) return { all, whole: true }
    cursor = page.cursor
  }
  return { all, whole: false }
}

export const totalOf = (all: Came[], hash: string, coin: string) =>
  all.reduce((sum, c) => (c.hash === hash && c.coin === coin ? sum + c.units : sum), 0n)

/** One payment our live line told us about, as Stellar has it: all of it, if one transaction paid several times. */
export async function cameAt(
  stellar: Stellar,
  m: Pick<Came, 'to' | 'from' | 'coin' | 'hash' | 'block'> & { units: string },
): Promise<Pick<Came, 'landed' | 'units' | 'from'> | undefined> {
  const { all } = await cameBetween(stellar, m.to, m.block, m.block + 1)
  const units = totalOf(all, m.hash, m.coin)
  const its = all.filter((c) => c.hash === m.hash && c.coin === m.coin)
  const first = its.find((c) => c.from === m.from) ?? its[0]
  return first && units >= BigInt(m.units) ? { landed: first.landed, units, from: first.from } : undefined
}

/** The shortest time between two blocks, so a time turned into blocks never falls short. */
const QUICKEST = 4_000
const MARGIN = 40
/** Everything since then, or for as long as Stellar's log goes back. `since`: what it searched begins no later than this. */
export async function cameSince(network: Network, owner: string, since: number) {
  const stellar = connect(network)
  const { sequence: newest, closeTime } = await stellar.ask((s) => s.getLatestLedger())
  // Payments carry Stellar's time. A device whose clock is slow would look for them in the wrong blocks.
  const now = Number(closeTime) * 1_000 || Date.now()
  const back = Math.min(Math.ceil(Math.max(0, now - since) / QUICKEST) + MARGIN, BRING.week, newest - 1)
  const starts = Array.from({ length: Math.ceil(back / SPAN) }, (_, i) => newest + 1 - (i + 1) * SPAN)
  const found = await Promise.all(
    starts.map((s) => cameBetween(stellar, owner, Math.max(s, newest + 1 - back), s + SPAN)),
  )
  return {
    all: found.flatMap((f) => f.all),
    whole: found.every((f) => f.whole),
    since: now - back * QUICKEST,
  }
}
