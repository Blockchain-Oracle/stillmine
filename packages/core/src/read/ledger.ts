/**
 * The same account, read from Stellar's ledger itself. For when the public account service has a bad moment: on 28
 * December 2026 it said "500" for every address on Testnet, while Stellar went on as always.
 *
 * The ledger can't be asked which coins an address has, only about one coin at a time. So the coins come from what the
 * address did, and they're held against the number of things Stellar counts there. If one is missing, this says nothing
 * at all: a coin left out would look like money that's gone.
 */
import { Keypair, xdr } from '@stellar/stellar-sdk'
import { idOf } from '../chain/changes.ts'
import { asset } from '../chain/coin.ts'
import { connect } from '../chain/stellar.ts'
import { LEND, type Network, USDC } from '../config/index.ts'
import { fromUnits } from '../money.ts'
import { type Account, type Coin, get } from './index.ts'

/** How far back its coins are looked for: pages of what it did, the newest first. */
const [PAGES, ROWS] = [5, 200]
/** Stellar's node answers about this many at once. */
const AT_ONCE = 150
const MEMO = 'config.memo_required'

interface Does {
  paging_token: string
  asset_code?: string
  asset_issuer?: string
  source_asset_code?: string
  source_asset_issuer?: string
  asset_balance_changes?: { asset_code?: string; asset_issuer?: string }[]
}

export async function fromLedger(
  network: Network,
  address: string,
  signal?: AbortSignal,
): Promise<Account | undefined> {
  const stellar = connect(network)
  const accountId = Keypair.fromPublicKey(address).xdrPublicKey()
  const line = (id: string) =>
    xdr.LedgerKey.trustline(
      new xdr.LedgerKeyTrustLine({ accountId, asset: asset(id).toTrustLineXdrObject() }),
    )
  const itself = xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId }))
  const memo = xdr.LedgerKey.data(new xdr.LedgerKeyData({ accountId, dataName: MEMO }))
  const coins = new Set([USDC[network.id], ...Object.keys(LEND[network.id].coins)])
  coins.delete('native')

  let from = ''
  for (let page = 0; page <= PAGES; page++) {
    const ids = [...coins].slice(0, AT_ONCE)
    // All of it in one question, so all of it was true at the same block.
    const { entries, latestLedger } = await stellar.ask((s) =>
      s.getLedgerEntries(itself, memo, ...ids.map(line)),
    )
    const a = entries.flatMap(({ val }) => (val.type === 'account' ? [val.value] : []))[0]
    if (!a) return empty(address, latestLedger)
    const notes = entries.flatMap(({ val }) => (val.type === 'data' ? [val.value] : []))
    const held = entries.flatMap(({ val }): Coin[] => {
      const id = val.type === 'trustline' && idOf(val.value.asset)
      if (!id) return []
      const [code = '', issuer = ''] = id.split(':')
      return [{ id, code, issuer, amount: fromUnits(val.value.balance) }]
    })
    if (held.length + a.signers.length + notes.length === a.numSubEntries) {
      const one = a.ext.type === 'v1' ? a.ext.value : undefined
      const two = one?.ext.type === 'v2' ? one.ext.value : undefined
      return {
        ...{ address, block: latestLedger, opened: true },
        coins: [{ id: 'native', code: 'XLM', amount: fromUnits(a.balance) }, ...held],
        oldKey: (a.thresholds.toBytes()[0] ?? 0) > 0,
        things: a.numSubEntries + (two?.numSponsoring ?? 0) - (two?.numSponsored ?? 0),
        offered: fromUnits(one?.liabilities.selling ?? 0n),
        memo: notes.some((n) => new TextDecoder().decode(n.dataValue.toBytes()) === '1'),
        sequence: String(a.seqNum),
      }
    }
    // Something of it isn't known yet. The service's other pages say what it ever had to do with.
    const url = `${network.horizon}/accounts/${address}/operations?order=desc&limit=${ROWS}${from}`
    const r = await get(url, signal)
    if (!r.ok) return undefined
    const { records } = ((await r.json()) as { _embedded: { records: Does[] } })._embedded
    const before = coins.size
    for (const o of records)
      for (const [code, issuer] of [
        [o.asset_code, o.asset_issuer],
        [o.source_asset_code, o.source_asset_issuer],
        ...(o.asset_balance_changes ?? []).map((c) => [c.asset_code, c.asset_issuer]),
      ])
        if (code && issuer) coins.add(`${code}:${issuer}`)
    const last = records.at(-1)
    if (!last || (coins.size === before && records.length < ROWS)) return undefined
    from = `&cursor=${last.paging_token}`
  }
  return undefined
}

const empty = (address: string, block: number): Account => ({
  ...{ address, block, opened: false, coins: [], oldKey: true, things: 0, offered: '0', memo: false },
})
