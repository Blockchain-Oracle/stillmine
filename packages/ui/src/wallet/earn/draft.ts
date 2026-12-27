/** What they want to do with the pool, as far as it's written, and what's known about it. */
import { t } from '@lingui/core/macro'
import { EARN, LEND, RESERVE } from '@stillmine/core/config'
import { allOwed, freeDown, leastDown, mostOwed, poolCoin } from '@stillmine/core/earn/check'
import { type Earn, goesIn, isRunning, openLike } from '@stillmine/core/flow'
import { fromUnits } from '@stillmine/core/money'
import { type Held, holdings } from '@stillmine/core/read/holdings'
import { ltr } from '@stillmine/core/say'
import { checkAmount, parseAmount } from '@stillmine/core/send/check'
import { FIX, sendProblem, WHY } from '@stillmine/core/words'
import { useHome, usePool, useSaved, useWallet } from '../bindings.tsx'
import { brief, codeOf, exact } from '../pieces.tsx'
import { written } from '../written.ts'
import { useLoan } from './loan.ts'
import type { Does } from './words.ts'

interface Draft {
  does?: Does
  coin?: string
  amount: string
  /** They asked for all of it. It grows by the second, so the number alone wouldn't say so. */
  all?: boolean
  /** How many times what they put down covers what they borrow. */
  covers?: number
  /** The one that stopped, when this is another try of it. */
  of?: string
}
const EMPTY: Draft = { amount: '' }
const { read, write, useIt } = written<Draft>('stillmine-earn', EMPTY)
export const readEarn = read
/** Another thing to do starts clean: an amount to lend is no amount to borrow. No change: a clean page. */
export const writeEarn = (wallet: string, change?: Partial<Draft>) => {
  if (change?.does && read(wallet).does !== change.does) write(wallet)
  write(wallet, change)
}

const smaller = (a: bigint, b: bigint) => (a < b ? a : b)
const XLM = 'native'
const ONE = 10_000_000n
const about = (units: bigint, coin: string) => ltr(`${brief(fromUnits(units))}\u00a0${codeOf(coin)}`)
const many = (units: bigint, coin: string) => ltr(`${exact(units)}\u00a0${codeOf(coin)}`)

/** `adds`: a coin this wallet has never held is added with the same yes, so not having it is no reason to stop. */
export function useEarn(does: Does, adds = false) {
  const { id, network } = useSaved()
  const kept = useIt(id)
  const d = kept.does === does ? kept : EMPTY
  const { actions } = useWallet()
  const { data: home } = useHome()
  const q = usePool(true)
  const pool = q.data
  const mine = pool?.mine
  const aboutLoan = !['lend', 'take-out', 'collect'].includes(does)
  /** Only these can't be done without knowing the prices. */
  const loansAsk = does === 'borrow' || does === 'take-back'
  const { loan, sides, borrows, noPrice, unread, prices } = useLoan(aboutLoan)
  const list = home ? holdings(home, actions) : []
  const held = (coin: string) => list.find((h) => h.id === coin)

  const from =
    does === 'lend'
      ? LEND[network].lends
      : does === 'take-out'
        ? Object.keys(mine?.lent ?? {}).filter((c) => (mine?.lent[c] ?? 0n) > 0n)
        : [does === 'borrow' || does === 'pay-back' ? borrows : XLM]
  const coinId =
    from.find((c) => c === d.coin) ??
    (does === 'lend' ? from.find((c) => (held(c)?.free ?? 0n) > 0n) : undefined) ??
    from[0] ??
    XLM
  const coin = { id: coinId, code: codeOf(coinId) }
  const there = pool && poolCoin(pool, coin.id)
  const free = held(coin.id)?.free ?? 0n
  /** What comes in can't arrive yet. */
  const isNew = !!home && !goesIn(does) && !held(coin.id)
  const allXlm = held(XLM)?.free ?? 0n
  // Stellar sets some XLM aside for a new coin, before any is put down.
  const aside = adds && isNew ? RESERVE.each : 0n
  const xlm = allXlm > aside ? allXlm - aside : 0n
  const lent = mine?.lent[coin.id] ?? 0n
  const covers = d.covers ?? EARN.covers
  const least = pool?.least ?? 0
  /** What has to be put down on top of what's there, for that much more. */
  const needs = (more: bigint, times = covers) => {
    const all = sides && leastDown(loan.owed + more, sides, least, times)
    if (all === undefined) return undefined
    const lacks = all > loan.down ? all - loan.down : 0n
    // Whole XLM, because that's a number they can read. Never more than they have.
    const whole = ((lacks + ONE - 1n) / ONE) * ONE
    return lacks <= xlm && whole > xlm ? xlm : whole
  }
  /** The most that would go through now. Nothing, while that isn't known. */
  const most = (() => {
    if (!there || !home) return undefined
    if (does === 'lend' || does === 'put-down') return free
    if (does === 'take-out') return smaller(lent, there.left)
    if (does === 'pay-back') {
      const grows = allOwed(loan.owed)
      if (free >= grows) return loan.owed
      const some = smaller(free, loan.owed + loan.owed - grows)
      return some > 0n ? some : 0n
    }
    if (does === 'take-back') {
      const back = loan.owed > 0n ? sides && freeDown(loan, sides, least) : loan.down
      return back === undefined ? undefined : smaller(back, there.left)
    }
    if (!sides) return undefined
    // A little less than all of it, as a little more is put down than has to be.
    const could = mostOwed(loan.down + xlm, sides, covers * EARN.over * 1.001) - loan.owed
    return smaller(could > 0n ? could : 0n, there.room)
  })()

  const units = parseAmount(d.amount)
  const more = does === 'borrow' && units ? needs(units) : undefined
  /** All of what's there, or owed. */
  const whole = does === 'take-out' ? lent : does === 'pay-back' ? loan.owed : loan.down
  const enough = does !== 'pay-back' || free >= allOwed(whole)
  const may =
    ['take-out', 'pay-back', 'take-back'].includes(does) && whole > 0n && (most ?? 0n) >= whole && enough
  const all = may && !!units && (!!d.all || units === whole || (does === 'pay-back' && units > whole))

  /** Another one would count on the same money, and on a loan that's about to change. */
  const first = actions.some((a) => a.what.kind === 'earn' && isRunning(a))
  /** The pool itself is in the way, whatever they type. */
  const shut = first
    ? ([WHY['one-first'], FIX['one-first']] as const)
    : pool && there
      ? ((does === 'lend' || does === 'put-down') && (pool.status > 3 || !there.open)) ||
        (does === 'borrow' && pool.status > 1)
        ? ([
            does === 'borrow' && pool.status < 4 ? t`Nobody can borrow right now` : WHY['pool-closed'],
            FIX['pool-closed'],
          ] as const)
        : (does === 'borrow' || (does === 'take-back' && loan.owed > 0n)) && noPrice
          ? ([WHY['no-price'], FIX['no-price']] as const)
          : undefined
      : undefined

  const wrong = ((): { text?: string; button?: string } | undefined => {
    if (!d.amount || !home || !there) return undefined
    if (units === undefined) return sendProblem('bad-amount', coin.code)
    if (units === 0n) return sendProblem('no-amount', coin.code)
    const h = held(coin.id)
    if (does === 'lend' || does === 'put-down') {
      const problem = h ? checkAmount({ amount: d.amount, coin: h }) : 'too-much'
      return problem && sendProblem(problem, coin.code)
    }
    if (does === 'pay-back') {
      if (units > allOwed(loan.owed)) return { text: t`You only owe ${about(loan.owed, coin.id)}.` }
      if (units > free) return { text: t`You have ${about(free, coin.id)}.` }
      // It grows by the second. Paid with exactly as much as it was a moment ago, a speck would stay owed.
      return units >= loan.owed && !enough
        ? {
            text: t`Paying it all back takes ${many(allOwed(loan.owed), coin.id)}. You have ${many(free, coin.id)}.`,
          }
        : undefined
    }
    if (does === 'take-out') {
      if (units > lent && !d.all) return { text: t`You lent ${about(lent, coin.id)}.` }
      return units > there.left && !all
        ? { text: t`Only ${about(there.left, coin.id)} can come out right now.` }
        : undefined
    }
    if (most === undefined || all) return undefined
    if (does === 'take-back')
      return units > most
        ? {
            text: most
              ? t`Only ${about(most, coin.id)} can come back while you owe this much.`
              : t`None of it can come back yet. Pay back some first.`,
          }
        : undefined
    if (units > there.room) return { text: t`Only ${about(there.room, coin.id)} can be borrowed right now.` }
    return more !== undefined && more > xlm
      ? { text: t`That takes ${about(more, XLM)}. You have ${about(xlm, XLM)}.` }
      : undefined
  })()

  const what = ((): Earn | undefined => {
    // What can come back depends on prices. Until they're here, nothing is offered.
    if (does === 'take-back' && most === undefined) return undefined
    if (!units || !there || wrong || shut || (does === 'borrow' && (more === undefined || (isNew && !adds))))
      return undefined
    const amount = !all ? units : does === 'pay-back' ? allOwed(loan.owed) : whole
    return {
      ...{ kind: 'earn', does, coin, amount: `${amount}` },
      ...(all && { all: true }),
      ...(more && { down: { coin: { id: XLM, code: 'XLM' }, amount: `${more}`, covers } }),
    }
  })()

  return {
    ...{ draft: d, home, pool, there, coin, from, free, xlm, lent, loan, sides, covers, needs, most },
    ...{ units, more, all, shut, wrong, what, least, noPrice, isNew },
    /** Everything that decides whether this can be done. */
    known: !!home && !!pool && (!aboutLoan || !!sides || noPrice || !loansAsk),
    /** The coin in their wallet. Missing while this wallet can't receive it yet. */
    held: held(coin.id) as Held | undefined,
    of: openLike(actions, 'earn', d.of)?.id,
    /** Not known, and nothing answers. */
    silent: (!pool && q.isError) || (aboutLoan && unread),
    busy: q.isFetching || prices.isFetching,
    again: () => {
      void q.refetch()
      if (aboutLoan) void prices.refetch()
    },
  }
}
