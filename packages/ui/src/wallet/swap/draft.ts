/** A swap being written, and what's known about both of its coins. */
import { type OtherId, SWAP, USDC } from '@stillmine/core/config'
import { openLike, type Swap } from '@stillmine/core/flow'
import { type Held, holdings } from '@stillmine/core/read/holdings'
import { checkAmount, parseAmount } from '@stillmine/core/send/check'
import { useHome, useListed, useSaved, useWallet } from '../bindings.tsx'
import { codeOf } from '../pieces.tsx'
import { written } from '../written.ts'

export interface Draft {
  /** The coins they picked. Until then the page picks two that are likely. */
  give?: string
  into?: string
  amount: string
  /** How far the price may move against them, in hundredths of a percent. */
  moves: number
  /** The one that stopped, when this is another try of it. */
  of?: string
  /** One side is dollars on another network. Then the other side is dollars here, and the coins above wait. */
  giveAt?: OtherId
  intoAt?: OtherId
  /** Whose address there gets them. */
  to?: string
  /** Only dollars go to other networks. This swap brings them, and then they go on to that one. */
  onto?: OtherId
}
export const {
  read: readSwap,
  write: writeSwap,
  useIt: useSwapDraft,
} = written<Draft>('stillmine-swap', { amount: '', moves: SWAP.usual })

/** What they get. `held`: missing while this wallet can't receive it yet. */
export interface Into extends Pick<Held, 'id' | 'code' | 'name'> {
  held?: Held
}

export function useSwap() {
  const { id, network } = useSaved()
  const d = useSwapDraft(id)
  const { actions } = useWallet()
  const { data: home } = useHome()
  const listed = useListed(network === 'mainnet')
  const list = home ? holdings(home, actions) : []
  const [xlm, dollars] = ['native', USDC[network]]
  const spendable = list.filter((h) => h.free > 0n)
  const give =
    list.find((h) => h.id === d.give) ??
    spendable.find((h) => h.id === xlm) ??
    spendable[0] ??
    list.find((h) => h.id === xlm)
  const giveId = give?.id ?? d.give ?? xlm
  const intoId = d.into && d.into !== giveId ? d.into : giveId === dollars ? xlm : dollars
  const held = list.find((h) => h.id === intoId)
  const code = codeOf(intoId)
  const into: Into = {
    ...{ id: intoId, code, name: held?.name ?? listed.get(intoId)?.name ?? code },
    ...(held && { held }),
  }
  const units = parseAmount(d.amount)
  const problem = give && checkAmount({ amount: d.amount, coin: give })
  const what: Swap | undefined =
    give && held && units && !problem
      ? {
          ...{ kind: 'swap', coin: { id: give.id, code: give.code }, amount: `${units}` },
          into: { id: held.id, code: held.code },
          // These three come with the dry run.
          ...{ gets: '0', least: '0', route: '', moves: d.moves },
        }
      : undefined
  /** One that stopped and could still happen. The next one takes its number, so only one of them ever does. */
  const of = openLike(actions, 'swap', d.of)?.id
  return { draft: d, home, list, spendable, give, giveId, into, units, problem, what, of }
}

/** A coin can't be swapped for itself, so picking the other one turns them around. */
export function pick(wallet: string, side: 'give' | 'into', coin: string, now: { give: string; into: Into }) {
  if (side === 'give')
    return writeSwap(wallet, {
      ...{ give: coin, into: coin === now.into.id ? now.give : now.into.id },
      ...(coin !== now.give && { amount: '' }),
    })
  const turns = coin === now.give && now.into.held
  writeSwap(wallet, { into: coin, ...(turns && { give: now.into.id, amount: '' }) })
}
