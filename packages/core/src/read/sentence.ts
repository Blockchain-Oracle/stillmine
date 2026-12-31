/**
 * What somebody typed into Search, read as they'd say it: "20 to Ana", "100 xlm in usdc", "ask Bayo for 5". It only says
 * what they may have meant. Whatever does something with it shows it first and asks.
 */
import { fromUnits } from '../money.ts'
import { cleanAmount, parseAmount, plainDigits } from '../send/check.ts'
import { plain } from './find.ts'

export type Does = 'pay' | 'ask' | 'swap'
/** The words of their language, each list with commas between: `pay, send, give`. */
export type Verbs = Record<Does, string> & {
  /** The coin after it is the one they want. */
  buy: string
  /** Words that say nothing by themselves: `to, for, in, of`. */
  small: string
}
interface One {
  id: string
  code: string
  name?: string | undefined
}
export interface Sentence {
  does?: Does
  /** Digits and one point. */
  amount?: string
  /** The coin the amount is in, or the first of two. */
  coin?: string
  /** The other one: what it's worth in, or what it's swapped into. */
  into?: string
  /** Everybody it could be, the closest first. */
  who: string[]
  /** A sum for somebody nobody here is called. It says nothing else then: it may only be words of a payment. */
  lost?: string
}

/** The coins people write as a sign. Dollars and euros on Stellar are these two. */
const SIGNS: Record<string, string> = { $: 'USDC', '€': 'EURC' }
const AMOUNT = /^([$€]?)(\d[\d.,\u066b\u066c]*|[.,]\d+)([$€]|[a-z][a-z0-9]*)?$/
/** The most there can ever be of one coin, in its smallest units. */
const MOST = 2n ** 63n - 1n

const list = (words: string) =>
  words
    .split(/[,،]/)
    .map((w) => plain(w.trim()))
    .filter(Boolean)

/**
 * As it goes into an amount box. Nothing: it isn't an amount. `1,000` is a thousand to one reader and one to another, so
 * `group` is what their language puts between thousands.
 */
export function readAmount(text: string, group: string): string | undefined {
  const digits = plainDigits(text)
    .replace(/\u066c/g, ',')
    .replace(/\u066b/g, '.')
  const marks = digits.match(/[.,]/g) ?? []
  const [first = '', last = ''] = [marks[0], marks.at(-1)]
  const both = first !== last
  // With both, the last is the point. The same one twice, or as their language writes a thousand, is no point at all.
  const none = !both && (marks.length > 1 || (first === group && /^[1-9]\d{0,2}[.,]\d{3}$/.test(digits)))
  const [whole = '', part = ''] = none || !marks.length ? [digits] : cut(digits, last)
  const between = both ? first : none ? first : ''
  if (between && !whole.split(between).every((g, i) => (i ? /^\d{3}$/ : /^\d{1,3}$/).test(g)))
    return undefined
  const clean = cleanAmount(`${between ? whole.replaceAll(between, '') : whole}${part && `.${part}`}`)
  const units = parseAmount(clean)
  return units && units <= MOST ? fromUnits(units) : undefined
}
const cut = (text: string, at: string) => [
  text.slice(0, text.lastIndexOf(at)),
  text.slice(text.lastIndexOf(at) + 1),
]

/**
 * `people`: everything each of them is called. Nothing comes back when a word is left over that belongs to nobody, so
 * "rent 20" is still looked for as it stands.
 */
export function readSentence(
  text: string,
  {
    people,
    coins,
    verbs,
    group,
  }: { people: { of: string; names: string[] }[]; coins: One[]; verbs: Verbs; group: string },
): Sentence | undefined {
  const digits = plainDigits(text)
  // Where a space stands between thousands, it doesn't end the amount.
  const joined = /\s/.test(group) ? digits.replace(/(\d)\s(?=\d{3}(?!\d))/g, '$1') : digits
  const words = plain(joined).split(/\s+/).filter(Boolean)
  const byCode = (w: string) => coins.find((c) => plain(c.code) === w)?.id
  /** By a word of its name, when no other coin has that word: `lumens`, and not `coin`. */
  const byName = (w: string) => {
    if (w.length < 4) return undefined
    const its = coins.filter((c) =>
      plain(c.name ?? '')
        .split(/\s+/)
        .includes(w),
    )
    return its.length === 1 ? its[0]?.id : undefined
  }
  const said: Sentence = { who: [] }
  const found: { id: string; at: number }[] = []
  let sum: number | undefined
  let buys = false
  const left: string[] = []
  const small = list(verbs.small)
  for (const [at, w] of words.entries()) {
    const [, before = '', digits, after = ''] = AMOUNT.exec(w) ?? []
    if (digits) {
      const amount = readAmount(digits, group)
      const sign = SIGNS[before] ?? SIGNS[after] ?? after
      const its = sign ? byCode(plain(sign)) : undefined
      // Two amounts, or one with letters nobody knows, isn't something we can act on.
      if (!amount || said.amount || (sign && !its)) return undefined
      said.amount = amount
      sum = at
      if (its) found.push({ id: its, at })
      continue
    }
    const does = (['pay', 'ask', 'swap'] as const).find((d) => list(verbs[d]).includes(w))
    if (does && !said.does) {
      said.does = does
      continue
    }
    if (!said.does && list(verbs.buy).includes(w)) {
      said.does = 'swap'
      buys = true
      continue
    }
    const coin = byCode(w)
    if (coin) found.push({ id: coin, at })
    else if (!small.includes(w)) left.push(w)
  }
  if (left.length) {
    const whole = left.join(' ')
    // Each word they typed starts one of the words of a name. The whole name comes before the start of one.
    said.who = people
      .flatMap(({ of, names }) => {
        const its = names.map(plain)
        if (its.includes(whole)) return [{ of, near: 0 }]
        const starts = its.some((n) => left.every((w) => n.split(/\s+/).some((part) => part.startsWith(w))))
        return starts ? [{ of, near: 1 }] : []
      })
      .sort((a, b) => a.near - b.near)
      .map((p) => p.of)
    if (!said.who.length)
      for (const w of left) {
        const id = byName(w)
        if (!id) return said.amount ? { who: [], lost: whole } : undefined
        found.push({ id, at: words.indexOf(w) })
      }
  }
  found.sort((a, b) => a.at - b.at)
  const coinIds = [...new Set(found.map((f) => f.id))]
  if (coinIds.length > 2 || (said.who.length && coinIds.length > 1)) return undefined
  // The amount is in the coin that stands next to it, wherever the other one is.
  const next = sum === undefined ? undefined : found.find((f) => f.at === sum || f.at === (sum ?? 0) + 1)?.id
  const coin = next ?? coinIds[0]
  const into = coinIds.find((id) => id !== coin)
  if (buys) {
    // What they give decides a swap, so how much they want to get can't be filled in.
    if (coin) said.into = coin
    if (into) said.coin = into
    delete said.amount
  } else {
    if (coin) said.coin = coin
    if (into) said.into = into
  }
  // One coin or one name by itself is something to look for, not something to do.
  const acts = !!said.amount || !!said.into || (!!said.does && (said.who.length > 0 || !!coin))
  return acts ? said : undefined
}

/**
 * "long btc", "short eth 5x 20": which coin, which way it should go, how many times, and how much of their money goes in.
 * Nothing when any word of it means something else.
 */
export function readTrade(
  text: string,
  {
    coins,
    ways,
    small,
    group,
  }: {
    coins: { id: string; names: string[] }[]
    ways: Record<'long' | 'short', string>
    small: string
    group: string
  },
): { id: string; long: boolean; times?: number; amount?: string } | undefined {
  let [long, id, times, amount] = [] as [boolean?, string?, number?, string?]
  const [longs, shorts, says] = [list(ways.long), list(ways.short), list(small)]
  for (const w of plain(plainDigits(text)).split(/\s+/).filter(Boolean)) {
    if (long === undefined && (longs.includes(w) || shorts.includes(w))) {
      long = longs.includes(w)
      continue
    }
    const many = /^(\d{1,2})[x×]$/.exec(w)?.[1]
    if (many && times === undefined) {
      times = Number(many)
      continue
    }
    const much = amount === undefined ? readAmount(w.replace(/^\$|\$$/, ''), group) : undefined
    if (much) {
      amount = much
      continue
    }
    const called = (fits: (name: string) => boolean) =>
      coins.find((c) => c.names.some((n) => fits(plain(n))))?.id
    const its = called((n) => n === w) ?? (w.length > 2 ? called((n) => n.startsWith(w)) : undefined)
    if (its && id === undefined) {
      id = its
      continue
    }
    if (!says.includes(w)) return undefined
  }
  if (id === undefined || long === undefined) return undefined
  return { id, long, ...(times && { times }), ...(amount && { amount }) }
}
