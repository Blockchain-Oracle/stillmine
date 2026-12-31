/**
 * The rows every amount has, wherever one is asked for: the amount, what it's paid with, the same amount the other way,
 * how much they have, and four amounts to press. The same things in the same places, so it's learnt once.
 */
import { t } from '@lingui/core/macro'
import { fromUnits } from '@stillmine/core/money'
import { locale, ltr } from '@stillmine/core/say'
import { showTyped } from '@stillmine/core/send/typing'
import type { CSSProperties, MouseEvent } from 'react'
import { Caret, Tick } from '../../icons/bold.tsx'
import { Sorted } from '../../icons/bold-market.tsx'
import { useHide, useMoney } from '../bindings.tsx'
import { brief, codeOf, Logo } from '../pieces.tsx'
import { Field, KEEPS } from './field.tsx'
import { type Ground, MONEY, mostOf, press, quickOf, type Sum, textOf, turned, typed } from './sum.ts'
import './amount.css'

/** A coin they can pay with, or get. */
export interface Purse {
  id: string
  name: string
  units: bigint
  usd?: number | undefined
}
export interface AmountOf {
  of: Sum
  ground: Ground
  onSum: (s: Sum) => void
  /** The same amount in the other unit: what somebody said it comes to, or about what it should. */
  same?: { text: string; real?: number | undefined; about: boolean } | undefined
  over: boolean
  /** Said in place of "You have …", when it's about money that lies somewhere else. */
  has?: string | undefined
  /** A little stays behind for the price, because another coin pays. So it's how far they can go, and not what they have. */
  nearly?: boolean | undefined
  /** There's nothing in the wallet, so every amount can only be looked at. */
  empty: boolean
  /** Whichever coin the list is about, and the ones there are. */
  coins: readonly Purse[]
  now: string
  /** What the list is for: "Pay with", or "Get". */
  asks: string
  /** The coin beside the amount is the one the page is about, so it stays. */
  fixed: boolean
  list: boolean
  onList: (open: boolean) => void
  onCoin: (id: string) => void
  /** They changed the amount, or what pays for it. */
  onUse?: () => void
}

/** Pressing it doesn't put the keyboard away. */
const stays = {
  [KEEPS]: '',
  onMouseDown: (e: MouseEvent) => {
    if (document.activeElement?.matches('.am-sum input')) e.preventDefault()
  },
}

/** The sign of their money, on the side where their country writes it. */
export function useSign() {
  const { parts } = useMoney()
  const all = new Intl.NumberFormat(locale(), parts(0).format).formatToParts(0)
  const [first, last] = [
    all.findIndex((p) => p.type === 'integer'),
    all.findLastIndex((p) => DIGIT.has(p.type)),
  ]
  const said = (of: typeof all) => of.map((p) => p.value.replace(/[\u200e\u200f\u061c]/g, '')).join('')
  return { before: said(all.slice(0, first)), after: said(all.slice(last + 1)).trim() }
}
/** Money as somebody would say it: "$10", and "$10.50". */
export function useWhole() {
  const { parts } = useMoney()
  return (dollars: number) => {
    const { value, format } = parts(dollars)
    const of = new Intl.NumberFormat(locale(), { ...format, trailingZeroDisplay: 'stripIfInteger' })
    return ltr(of.format(value).replace(/[\u200e\u200f\u061c]/g, ''))
  }
}
const DIGIT = new Set(['integer', 'decimal', 'fraction', 'group'])

export function Amount(p: AmountOf) {
  const { of: s, ground: g, same, over, empty, now, coins, fixed, list } = p
  const { money, parts } = useMoney()
  const onSum = (to: Sum) => {
    p.onUse?.()
    p.onSum(to)
  }
  const hide = useHide()
  const sign = useSign()
  const whole = useWhole()
  const inMoney = s.unit === MONEY
  const from = codeOf(g.from.id)
  const has =
    s.unit === g.from.id || !g.from.usd
      ? ltr(`${brief(fromUnits(g.from.free))} ${from}`)
      : whole(mostOf(g) / (g.rate || 1))
  const other = inMoney ? g.other && codeOf(g.other.id) : parts(0).used
  const quick = quickOf(s, g, empty)
  /** Shown as they'd see it in the field, with their money's sign. */
  const say = (text: string) => {
    const n = Number(text)
    const many = n >= 1e4 && !inMoney ? brief(text) : showTyped(text, locale())
    return inMoney ? ltr(`${sign.before}${many}${sign.after && `\u00a0${sign.after}`}`) : ltr(many)
  }
  const one = fixed || coins.length < 2
  return (
    <>
      <div className="am">
        <div className="am-row">
          <Field
            text={textOf(s, g)}
            before={inMoney ? sign.before : ''}
            after={inMoney ? sign.after : codeOf(s.unit)}
            label={inMoney ? t`How much, in ${parts(0).used}` : t`How much, in ${codeOf(s.unit)}`}
            {...{ over }}
            turns={!!s.was}
            onType={(text) => onSum(typed(s, text, g))}
          />
          <button
            type="button"
            className="am-coin"
            disabled={one}
            aria-haspopup="listbox"
            aria-expanded={list}
            aria-label={one ? from : t`${p.asks}: ${from}. Change it`}
            onClick={() => p.onList(!list)}
          >
            <Logo id={g.from.id} code={from} />
            <b>{from}</b>
            {!one && <Caret size={15} />}
          </button>
        </div>
        <div className="am-row">
          <button
            type="button"
            className="am-same"
            disabled={!other}
            aria-label={other && t`Type in ${other} instead`}
            onClick={() => onSum(turned(s, g, same?.real))}
            {...stays}
          >
            {other && <Sorted size={16} />}
            <span key={s.unit} data-turns={!!s.was || undefined}>
              {same && (same.about ? t`about ${same.text}` : same.text)}
            </span>
          </button>
          <button
            type="button"
            className="am-has"
            data-over={over || undefined}
            disabled={empty || !g.from.free}
            onClick={() => onSum(press(s, 'max', g))}
            {...stays}
          >
            {p.has ?? (p.nearly ? t`Up to ${hide(has)}` : t`You have ${hide(has)}`)}
          </button>
        </div>
      </div>
      {list ? (
        <div className="am-list" role="listbox" aria-label={p.asks}>
          {coins.map((c) => (
            <button
              key={c.id}
              type="button"
              role="option"
              aria-selected={c.id === now}
              onClick={() => {
                p.onUse?.()
                p.onCoin(c.id)
              }}
            >
              <Logo id={c.id} code={codeOf(c.id)} />
              <span>
                <b>{c.name}</b>
                <small>{hide(ltr(`${brief(fromUnits(c.units))} ${codeOf(c.id)}`))}</small>
              </span>
              {c.usd !== undefined && <em>{hide(money((Number(c.units) / 1e7) * c.usd))}</em>}
              <Tick size={18} />
            </button>
          ))}
        </div>
      ) : (
        <div className="am-quick" style={{ '--n': quick.length + 1 } as CSSProperties}>
          {quick.map((q, k) => (
            <button
              // biome-ignore lint/suspicious/noArrayIndexKey: always the same three places
              key={k}
              type="button"
              disabled={q.off}
              aria-pressed={q.on}
              onClick={() => onSum(press(s, k, g))}
              {...stays}
            >
              {q.part ? ltr(`${q.text}%`) : q.text ? say(q.text) : '—'}
            </button>
          ))}
          <button
            type="button"
            disabled={empty || !g.from.free}
            aria-pressed={s.part === 'max' && !empty}
            onClick={() => onSum(press(s, 'max', g))}
            {...stays}
          >{t`Max`}</button>
        </div>
      )}
    </>
  )
}
