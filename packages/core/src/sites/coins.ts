/**
 * What the coins in a site's paper are called. Stellar's own say it themselves. Any other is a contract somebody wrote,
 * so it's asked, and what it answers is only ever shown as its own word.
 */
import { dryRun, NOBODY, type Stellar } from '../chain/index.ts'
import { read } from '../chain/value.ts'
import type { Moves } from './ask.ts'

export interface Called {
  code: string
  /** Digits after the point. */
  places: number
}

/** Short enough for a row, in letters anybody can read. */
export const plain = (said: unknown) =>
  typeof said === 'string'
    ? said
        .replace(/[^\p{L}\p{N} .&/-]/gu, '')
        .trim()
        .slice(0, 24)
    : ''

async function called(stellar: Stellar, contract: string): Promise<Called | undefined> {
  const ask = async (what: string) => {
    const { result } = await dryRun(stellar, NOBODY, { contract, function: what, args: [], inside: [] })
    return result && read<unknown>(result.retval)
  }
  const [code, places] = await Promise.all([ask('symbol'), ask('decimals')]).catch(() => [])
  const name = plain(code)
  return name && typeof places === 'number' && places <= 30 ? { code: name, places } : undefined
}

/** Only the ones that aren't Stellar's own. One that doesn't answer isn't in it. */
export async function nameCoins(stellar: Stellar, all: Moves[]): Promise<Record<string, Called>> {
  const ids = [
    ...new Set(all.flatMap(({ coin, item }) => (/^C[A-Z2-7]{55}$/.test(coin) && !item ? [coin] : []))),
  ]
  const said = await Promise.all(ids.map(async (id) => [id, await called(stellar, id)] as const))
  return Object.fromEntries(said.flatMap(([id, c]) => (c ? [[id, c]] : [])))
}
