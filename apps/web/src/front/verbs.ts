/** What the wallet does, one after another: what's said, what goes in and comes out, and what the phone shows. */
import { t } from '@lingui/core/macro'
import { LEND, USDC } from '@stillmine/core/config'
import type { Show } from '@stillmine/ui/guest'
import arc from '@stillmine/ui/logos/networks/arc.svg?no-inline'
import usdc from '@stillmine/ui/logos/usdc.svg?no-inline'
import xlm from '@stillmine/ui/logos/xlm.svg?no-inline'
import { real } from './real.ts'

/** A coin, a network, or somebody's address. */
export type End = { logo: string; on?: 'black' | 'white'; name: string } | { who: string; name: string }
export interface Verb {
  name: string
  says: string
  ends: readonly [End, End]
  /** The real one, on Stellar's public record. */
  hash?: string
  show: Show
}
const lumens: End = { logo: xlm, on: 'black', name: 'XLM' }
const dollars: End = { logo: usdc, name: 'USDC' }
const us: End = { who: real.address, name: 'Stillmine' }
const ada: End = { who: real.pay.to, name: 'Ada' }
const dollar = USDC.testnet

export const verbs = (): Verb[] => [
  {
    ...{ name: t`Hold`, says: t`Everything you have on one line, in the money you think in.` },
    ...{ ends: [lumens, dollars], show: { at: '/' } },
  },
  {
    name: t`Pay`,
    says: t`A name, an address, an exchange, or just a link. They don’t need a wallet first.`,
    ends: [dollars, ada],
    hash: real.pay.hash,
    show: { at: '/send/check', send: { typed: real.pay.to, to: real.pay.to, amount: '25', coin: dollar } },
  },
  {
    name: t`Get paid`,
    says: t`Show your code or send a link. It’s there in seconds.`,
    ...{ ends: [ada, us], hash: real.paid.hash, show: { at: '/receive' } },
  },
  {
    name: t`Swap`,
    says: t`You approve once, and we add no fee. A swap that fails costs you nothing.`,
    ends: [lumens, dollars],
    hash: real.swap.hash,
    show: { at: '/swap', swap: { give: 'native', into: dollar, amount: '500' } },
  },
  {
    name: t`Bridge`,
    says: t`Connect MetaMask or another wallet and bring USDC in from eight networks. Or send it out to them.`,
    ends: [dollars, { logo: arc, on: 'white', name: 'Arc' }],
    hash: real.bridge.hash,
    show: { at: '/swap', swap: { give: dollar, intoAt: 'arc', to: real.bridge.to, amount: '12' } },
  },
  {
    name: t`Earn`,
    says: t`Lend dollars and collect interest by the second. The rate moves, and you can lose money.`,
    ...{ ends: [dollars, dollars], hash: real.lend.hash, show: { at: '/earn' } },
  },
  {
    name: t`Borrow`,
    says: t`Put XLM down, take dollars out, and see how far XLM can fall before some of it is sold.`,
    ends: [lumens, dollars],
    hash: real.borrow.hash,
    show: { at: '/earn/borrow', earn: { does: 'borrow', coin: LEND.testnet.borrows, amount: '40' } },
  },
]
