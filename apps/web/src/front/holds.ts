/** What our front page asks Stellar. Fetched after the first picture, so that one waits for nothing. */
import { NETWORKS, USDC } from '@stillmine/core/config'
import { readAccount } from '@stillmine/core/read'

/** The dollars at an address on Mainnet, now. */
export const holds = async (address: string) =>
  Number((await readAccount(NETWORKS.mainnet, address)).coins.find((c) => c.id === USDC.mainnet)?.amount ?? 0)

/** Whether the old key of an address on Testnet is off, now. */
export async function keyOff(address: string, signal: AbortSignal): Promise<boolean> {
  const a = await readAccount(NETWORKS.testnet, address, signal)
  if (!a.opened) throw new Error('Not there')
  return !a.oldKey
}
