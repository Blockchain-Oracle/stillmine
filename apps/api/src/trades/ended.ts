/**
 * How a trade ended, out of the transaction that ended it. The market's own words leave out what was put in and what
 * was paid, but Stellar keeps the trade as it stood just before, the order that went off, and the payment itself.
 */
import { type rpc, StrKey, scValToNative, type xdr } from '@stellar/stellar-sdk'
import { coinContract, type Stellar } from '@stillmine/core/chain'
import { NOETHER } from '@stillmine/core/config'
import { costsToOpen, type Ended, isTradeCoin } from '@stillmine/core/trade'

type Said = Pick<rpc.Api.GetSuccessfulTransactionResponse, 'resultMetaXdr' | 'events' | 'createdAt'>
type Position = {
  asset: string
  collateral: bigint
  size: bigint
  entry_price: bigint
  direction: number
  leverage: number
}
const STOP_LOSS = 1
const TAKE_PROFIT = 2
const TRAILING = 4

/** What a contract kept under a name, before this and after it. */
function records(meta: xdr.TransactionMeta) {
  const [before, after] = [new Map<string, unknown>(), new Map<string, unknown>()]
  const all = 'value' in meta && meta.value && 'operations' in meta.value ? meta.value.operations : []
  for (const c of all.flatMap((o) => o.changes)) {
    if (c.type !== 'ledgerEntryState' && c.type !== 'ledgerEntryUpdated') continue
    if (c.value.data.type !== 'contractData') continue
    const { key, val } = c.value.data.value
    try {
      const name = scValToNative(key) as unknown
      if (!Array.isArray(name)) continue
      const says = scValToNative(val) as unknown
      const by = c.type === 'ledgerEntryState' ? before : after
      if (by === after || !before.has(name.join(' '))) by.set(name.join(' '), says)
    } catch {
      // Not something anybody here reads.
    }
  }
  return { before, after }
}

/** Every trade of this address that this transaction closed, whole or in part. */
export function endedIn(stellar: Stellar['network'], t: Said, hash: string, trader: string): Ended[] {
  const its = NOETHER[stellar.id]
  if (!its) return []
  const { before, after } = records(t.resultMetaXdr)
  const events = (t.events?.contractEventsXdr ?? []).flat().map((e) => ({
    by: e.contractId ? StrKey.encodeContract(e.contractId.toBytes()) : '',
    topics: e.body.value.topics.map((x) => scValToNative(x) as unknown),
    data: e.body.value.data,
  }))
  const market = events.filter((e) => e.by === its.market)
  const dollar = coinContract(its.coin, stellar.passphrase)
  const paid = events
    .filter((e) => e.by === dollar && e.topics[0] === 'transfer' && e.topics[2] === trader)
    // What the guard itself takes from its owner isn't pay.
    .filter((e) => e.topics[1] === its.market || e.topics[1] === its.vault)
    .reduce((sum, e) => sum + amountOf(e.data), 0n)
  const went = market.find((e) => e.topics[0] === 'order_executed')
  const order = went
    ? (before.get(`Order ${(scValToNative(went.data) as bigint[])[0]}`) as { order_type: number } | undefined)
    : undefined
  const refund = market.find((e) => e.topics[0] === 'liq_refund')
  const kept = refund ? (scValToNative(refund.data) as bigint[])[3] : undefined

  return market.flatMap((e): Ended[] => {
    const name = String(e.topics[0])
    if (!/^(position_(closed|reduced|liquidated|partial_liq)|adl_executed)$/.test(name)) return []
    const said = scValToNative(e.data) as unknown[]
    const id = String(said[0])
    const p = before.get(`Position ${id}`) as Position | undefined
    if (!p || said[1] !== trader || !isTradeCoin(p.asset)) return []
    const now = after.get(`Position ${id}`) as Position | undefined
    const [size, collateral] = [p.size - (now?.size ?? 0n), p.collateral - (now?.collateral ?? 0n)]
    const price = name === 'position_reduced' || name === 'adl_executed' ? said[5] : said[6]
    const type = order?.order_type
    return [
      {
        ...{
          by: 'noether',
          id,
          on: p.asset,
          long: p.direction === 0,
          times: p.leverage,
          // Its type says a number, and it comes as text.
          at: Number(t.createdAt),
          hash,
        },
        ...{ put: String(collateral + costsToOpen('noether', size)), back: String(paid) },
        ...{ size: String(size), from: String(p.entry_price), price: String(price) },
        why:
          name === 'position_liquidated' || name === 'position_partial_liq' || name === 'adl_executed'
            ? 'end'
            : type === TAKE_PROFIT
              ? 'profit'
              : type === STOP_LOSS || type === TRAILING
                ? 'stop'
                : 'self',
        ...(kept && { kept: String(kept) }),
        ...(now && { left: String(now.size) }),
      },
    ]
  })
}

/** Coins with a memo say more than the amount. */
function amountOf(data: xdr.ScVal): bigint {
  const said = scValToNative(data) as bigint | { amount: bigint }
  return typeof said === 'bigint' ? said : said.amount
}
