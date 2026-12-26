/** Who a payment is for, what's known about them, and the payment as it's written so far. */
import { t } from '@lingui/core/macro'
import { accountOf } from '@stillmine/core/address'
import { minuteIn } from '@stillmine/core/config'
import type { Give, Send, What } from '@stillmine/core/flow'
import { fromUnits } from '@stillmine/core/money'
import { isPaid, isPayable, looksLike, recentPeople } from '@stillmine/core/people'
import { type Looked, lookUp } from '@stillmine/core/people/look'
import { lookUp as whoIs } from '@stillmine/core/people/names'
import { readOutside } from '@stillmine/core/reach'
import { holdings } from '@stillmine/core/read/holdings'
import {
  checkReceiver,
  checkTyped,
  goesByLink,
  parseAmount,
  type Receiver,
  type SendProblem,
} from '@stillmine/core/send/check'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo } from 'react'
import { useLocation } from 'wouter'
import { useAroundWallet, useHome, useMoney, useNameOf, useSaved, useWallet } from '../bindings.tsx'
import { type Draft, memoIn } from '../draft.ts'
import { codeOf, itemName } from '../pieces.tsx'

/** More than anyone has, for asking whether an address is fine before there's an amount. */
const LOTS = 2n ** 62n
const ANY = { id: 'native', units: LOTS, free: LOTS }
/** Said where the address is given: no amount and no coin would change these. */
export const ABOUT_WHO: readonly SendProblem[] = [
  ...(['own-address', 'bad-address', 'not-open', 'no-contract', 'would-be-stuck'] as const),
  ...(['only-sends', 'retired', 'fraud'] as const),
]

/** Who an address is and what it takes. Looked up as soon as it's whole, and again only if that's old. */
export function useReceiver(to: string) {
  const { server } = useAroundWallet()
  const { network, owner } = useSaved()
  return useQuery({
    queryKey: [network, to, 'receiver'],
    queryFn: ({ signal }) => lookUp({ network, to, server }, signal),
    enabled: isPayable(to) && accountOf(to) !== owner,
    refetchInterval: false,
    meta: { passing: true },
  })
}

/** `ada*example.com`, asked from the site itself, every time. */
export const useStar = (name?: string) =>
  useQuery({
    queryKey: ['star', name],
    queryFn: () => whoIs(name ?? '', readOutside),
    enabled: !!name,
    ...{ retry: false, refetchInterval: false, gcTime: 0, meta: { passing: true } },
  })

export const nobody = () => t`Nobody has that name. Paste their address.`

export const publicly = (r?: Receiver) => (r?.known === 'unknown' ? undefined : r?.known)
/** An exchange has nowhere to put a collectible. */
export const noItems = (r?: Receiver) => !!r && (r.memo || !!publicly(r)?.memo)

/** What's wrong with this address, whatever would be sent there. */
export function aboutWho(d: Draft, from: string, r?: Looked): SendProblem | undefined {
  if (!d.to) return undefined
  const memo = memoIn(d, r?.memoKind)
  const good = memo && memo !== 'bad-memo' ? memo : undefined
  return (
    checkTyped({ to: d.to, amount: '1', from, coin: ANY, xlm: LOTS }) ??
    (r && checkReceiver(r, 'native', LOTS, { to: d.to, memo: good }, d.said))
  )
}

/**
 * The people they know, and whether this address only looks like one of them, or is where a saved name leads now. It's
 * asked on the first page. Until it's answered, no other page lets the payment go on: `known` is the one they know.
 */
export function useStranger(d: Pick<Draft, 'to' | 'star' | 'said'>) {
  const { network, owner } = useSaved()
  const { people, wallets } = useWallet()
  const { data: home } = useHome()
  const [recent, paid] = useMemo(() => {
    const rows = home?.history?.rows ?? []
    return [recentPeople(rows, owner), new Set(rows.filter(isPaid).map((r) => r.who))]
  }, [home?.history, owner])
  const saved = people.filter((p) => p.network === network)
  if (!d.to || d.said.other) return { recent, saved }
  const was = d.star && saved.find((p) => p.star?.toLowerCase() === d.star?.toLowerCase())
  const moved = was && was.address !== d.to ? was : undefined
  const mine = wallets.map((w) => w.owner)
  // Everyone they paid, not only the few who are shown.
  const all = [...paid, ...saved.map((p) => p.address), ...mine]
  return { recent, saved, moved, known: moved?.address ?? looksLike(d.to, all) }
}
/** For the pages after the first. The browser's own Forward gets there too. */
export function useAnswered(d: Draft) {
  const { known } = useStranger(d)
  const [, go] = useLocation()
  useEffect(() => {
    if (known) go('/send', { replace: true })
  }, [known, go])
}

/** The payment as it's written so far, and what's still wrong with it. */
export function useWritten(d: Draft) {
  const { owner, network } = useSaved()
  const { actions } = useWallet()
  const { data: home } = useHome()
  const receiver = useReceiver(d.to)
  const link = d.link && minuteIn(d.link, Date.now())
  const all = home ? holdings(home, actions) : []
  const list = link ? all.filter((h) => goesByLink(network, h.id)) : all
  // Another coin never takes its place: the same number of it is another amount of money.
  const coin = list.find((h) => h.id === d.coin)
  const code = codeOf(d.coin)
  /** They don't have it. `twin`: they have one with the same name, from another maker. */
  const lacks = home && !coin ? { twin: list.some((h) => h.code === code) } : undefined
  const units = parseAmount(d.amount)
  const typed = memoIn(d, receiver.data?.memoKind)
  const memo = typed && typed !== 'bad-memo' ? typed : undefined
  const to = { to: d.to, memo, ...(link && { link }) }
  // Whether they can have this coin at all is known before there's an amount, so it's said first.
  const theirs = coin && receiver.data && checkReceiver(receiver.data, coin.id, units || LOTS, to, d.said)
  const mine =
    coin &&
    checkTyped({
      ...{ ...to, amount: d.amount, from: owner, coin },
      xlm: list.find((h) => h.id === 'native')?.free ?? 0n,
    })
  const problem =
    typed === 'bad-memo' ? typed : theirs === 'opens-with-more' ? (mine ?? theirs) : (theirs ?? mine)
  const what: Send | undefined =
    coin && !problem && (link || receiver.data) && units !== undefined
      ? {
          ...{ kind: 'send', coin: { id: coin.id, code: coin.code }, amount: units.toString(), to: d.to },
          ...(memo && { memo }),
          ...(link && { link }),
          ...(receiver.data?.opened === false && { opens: true }),
        }
      : undefined
  return { receiver, list, coin, code, lacks, units, memo, theirs, problem, what }
}

/** Handing over a collectible: only the address can be wrong. */
export function giving(d: Draft, from: string, r?: Looked): Give | undefined {
  const problem = aboutWho(d, from, r)
  if (!d.item || !d.to || !r || noItems(r) || (problem && ABOUT_WHO.includes(problem))) return undefined
  return { kind: 'give', item: d.item, to: d.to }
}

/** The name they typed, or the one we know them by. */
export function usePayee(d: Pick<Draft, 'to' | 'star'>): string {
  const name = useNameOf(d.to)
  return d.star ?? name
}

/** What goes along, to show: a link's date is in it too, a long way behind the point. Never less than it is. */
export const roundly = (units: bigint) => ((units + 99_999n) / 100_000n) * 100_000n

/** Over the amount: who it's for. */
export function useTowards(d: Pick<Draft, 'to' | 'star' | 'link'>): string {
  const who = usePayee(d)
  return d.link ? t`By link` : d.to ? t`To ${who}` : ''
}

/** The line under the amount: about how much money that is. Nothing, for a coin nobody has a price for. */
export function useWorth() {
  const { data: home } = useHome()
  const { money } = useMoney()
  return (w: What) => {
    if (w.kind === 'give') return itemName(w.item)
    const price = home?.prices[w.coin.id]?.usd
    return price === undefined ? '' : money(Number(fromUnits(BigInt(w.amount))) * price)
  }
}
