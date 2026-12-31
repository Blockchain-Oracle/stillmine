/** What they typed, read the way it's said in their language. */
import { t } from '@lingui/core/macro'
import { isPayable } from '@stillmine/core/people'
import { readSentence, readTrade, type Sentence, type Verbs } from '@stillmine/core/read/sentence'
import { locale } from '@stillmine/core/say'
import type { Someone } from '../everyone.tsx'
import type { One } from '../swap/coins-there.ts'

/** English words are understood in every language, beside its own. */
const ENGLISH: Verbs = {
  pay: 'pay, send, give, transfer',
  ask: 'ask, request, charge',
  swap: 'swap, exchange, convert, change, trade, sell',
  buy: 'buy, get',
  small: 'to, for, from, in, into, of, with, is, how, much, worth, the, me, my',
}
const verbs = (): Verbs => ({
  pay: t({
    message: 'pay, send, give, transfer',
    context: 'What people type to pay somebody. As many words as are usual, with commas between',
  }),
  ask: t({
    message: 'ask, request, charge',
    context: 'What people type to ask somebody for money. Words with commas between',
  }),
  swap: t({
    message: 'swap, exchange, convert, change, trade, sell',
    context: 'What people type to swap one coin for another. Words with commas between',
  }),
  buy: t({
    message: 'buy, get',
    context: 'What people type before the coin they want. Words with commas between',
  }),
  small: t({
    message: 'to, for, from, in, into, of, with, is, how, much, worth, the, me, my',
    context: 'Small words around a name, an amount or a coin. Words with commas between',
  }),
})
/** What stands between thousands where they live. */
const group = () =>
  new Intl.NumberFormat(locale()).formatToParts(1_234_567).find((p) => p.type === 'group')?.value ?? ','

/** "long btc 5x". `coins`: the ones that can go long or short, with every name they go by. */
export function saidTrade(text: string, coins: { id: string; names: string[] }[]) {
  const long = t({
    message: 'long, up',
    context: 'What people type before a coin whose price they think will rise. Words with commas between',
  })
  const short = t({
    message: 'short, down',
    context: 'What people type before a coin whose price they think will fall. Words with commas between',
  })
  return readTrade(text, {
    ...{ coins, group: group() },
    ways: { long: `${long},long`, short: `${short},short` },
    small: `${verbs().small},${ENGLISH.small},on,go,a,perp`,
  })
}

/** `coins`: the known ones first, so a copy with the same name never takes their place. */
export function said(text: string, people: readonly Someone[], coins: readonly One[]): Sentence | undefined {
  // Marks for direction come along with what's copied from a page.
  const clean = text.replace(/[\u200e\u200f\u061c\u2066-\u2069]/g, '')
  const [theirs, kinds] = [verbs(), Object.keys(ENGLISH) as (keyof Verbs)[]]
  const both = Object.fromEntries(kinds.map((k) => [k, `${theirs[k]},${ENGLISH[k]}`])) as Verbs
  // Somebody nobody here knows can stand in it too, by their address.
  const strangers = clean.split(/\s+/).filter((w) => isPayable(w.toUpperCase()))
  return readSentence(clean, {
    people: [
      ...people.map((p) => ({ of: p.of, names: [p.name, p.star, p.of].filter((n) => !!n) as string[] })),
      ...strangers
        .filter((w) => !people.some((p) => p.of === w.toUpperCase()))
        .map((w) => ({ of: w.toUpperCase(), names: [w] })),
    ],
    coins: [...coins],
    ...{ verbs: both, group: group() },
  })
}

/** Their secret key, or the words that bring a wallet back. Nothing typed here ever looks like either. */
export const isSecret = (text: string) =>
  /(?:^|[^A-Z0-9])S[A-Z2-7]{20}/.test(text) ||
  /(?:^|[^a-z0-9])s[a-z2-7]{40}/i.test(text) ||
  text.trim().split(/[\s,;]+/).length >= 12
