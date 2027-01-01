/** What our front page asks Stellar. Fetched after the first picture, so that one waits for nothing. */
import { NETWORKS, USDC } from '@stillmine/core/config'
import { readAccount } from '@stillmine/core/read'

/** The two balances come from one ledger read. A missing account is not an empty wallet. */
export async function holds(address: string) {
  const account = await readAccount(NETWORKS.mainnet, address, AbortSignal.timeout(12000))
  if (!account.opened) throw new Error('No bounty account')
  const amount = (id: string) => account.coins.find((c) => c.id === id)?.amount
  const usdc = amount(USDC.mainnet) ?? '0'
  const xlm = amount('native')
  if (!xlm || !Number.isFinite(Number(usdc)) || !Number.isFinite(Number(xlm))) throw new Error('No balance')
  return { usdc, xlm, off: !account.oldKey }
}

/** Whether the old key of an address on Testnet is off, now. */
export async function keyOff(address: string, signal: AbortSignal): Promise<boolean> {
  const a = await readAccount(NETWORKS.testnet, address, signal)
  if (!a.opened) throw new Error('Not there')
  return !a.oldKey
}
