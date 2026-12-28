/** What an address holds after a transaction, read from the transaction itself. No second question, no old answer. */
import { Address, Asset, type xdr } from '@stellar/stellar-sdk'
import type { Balance } from '../flow/action.ts'

export const idOf = (a: xdr.TrustLineAsset): string | undefined => {
  if (a.type === 'assetTypePoolShare') return undefined
  if (a.type === 'assetTypeNative') return 'native'
  const asset = Asset.fromOperation(a as unknown as xdr.Asset)
  return `${asset.getCode()}:${asset.getIssuer()}`
}

export function balancesAfter(meta: xdr.TransactionMeta, owner: string): Balance[] {
  if (meta.type !== 'v4' && meta.type !== 'v3') return []
  const held = new Map<string, string>()
  for (const { changes } of meta.value.operations)
    for (const c of changes) {
      if (c.type !== 'ledgerEntryUpdated' && c.type !== 'ledgerEntryCreated') continue
      const { data } = c.value
      if (data.type !== 'account' && data.type !== 'trustline') continue
      if (Address.account(data.value.accountId.value.toBytes()).toString() !== owner) continue
      const id = data.type === 'account' ? 'native' : idOf(data.value.asset)
      if (id) held.set(id, data.value.balance.toString())
    }
  return [...held].map(([id, units]) => ({ id, units }))
}
