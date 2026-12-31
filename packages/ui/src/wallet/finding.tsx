/** Looking for something in what happened. What they pick stands in the search field as its picture: a face, or a coin. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { gave } from '@stillmine/core/flow'
import { fromUnits } from '@stillmine/core/money'
import { asFile, type Item } from '@stillmine/core/read/activity'
import {
  type Choices,
  choices,
  fits,
  KINDS,
  type Kind,
  type Look,
  monthOf,
  type Part,
  startOf,
  totals,
} from '@stillmine/core/read/find'
import { capital, day, locale, ltr } from '@stillmine/core/say'
import { placeName } from '@stillmine/core/words'
import { type ReactNode, type RefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Search } from '../icons/bold.tsx'
import { Trend } from '../icons/bold-market.tsx'
import { Close, Sliders } from '../icons/bold-more.tsx'
import { Ticket } from '../icons/bold-round.tsx'
import type { Icon } from '../icons/few.tsx'
import { ArrowDown, ArrowUp, Percent, Repeat, ShieldTick } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { saveFile } from '../save.ts'
import { useCalled, useHide, useNames, useSaved, useWallet } from './bindings.tsx'
import { Digits } from './digits.tsx'
import { Face } from './face.tsx'
import { brief, Logo } from './pieces.tsx'
import { TextButton } from './pieces-more.tsx'
import { named } from './rows.tsx'

const KIND: Record<Kind, { name: string; Icon: Icon }> = {
  sent: {
    get name() {
      return t`Sent`
    },
    Icon: ArrowUp,
  },
  received: {
    get name() {
      return t`Received`
    },
    Icon: ArrowDown,
  },
  swaps: {
    get name() {
      return t`Swaps`
    },
    Icon: Repeat,
  },
  trades: {
    get name() {
      return t`Long or short`
    },
    Icon: Trend,
  },
  rounds: {
    get name() {
      return t`Up or Down`
    },
    Icon: Ticket,
  },
  earn: {
    get name() {
      return t`Earn`
    },
    Icon: Percent,
  },
  security: {
    get name() {
      return t`Security`
    },
    Icon: ShieldTick,
  },
}
/** Its year only when it's another one. */
const monthName = (month: string) => {
  const at = startOf(month)
  const other = new Date(at).getFullYear() !== new Date().getFullYear()
  const name = new Intl.DateTimeFormat(locale(), { month: 'long', ...(other && { year: 'numeric' }) })
  return capital(name.format(at))
}

export type Picked = Omit<Look, 'words'>
const PARTS: readonly Part[] = ['who', 'coin', 'kind', 'month']
export const without = <L extends Look>(look: L, part: keyof Look): L => {
  const { [part]: _, ...rest } = look
  return rest as L
}

/** What the lines call things, so what can be read on the screen can be found by typing it. */
export function useSays() {
  const names = useNames()
  return useCallback(
    (i: Item): (string | undefined)[] => {
      if (i.from === 'here') {
        const { what: w } = i.action
        const units = w.kind === 'swap' ? gave(w, i.action.end) : 'amount' in w ? BigInt(w.amount) : undefined
        const amount = units === undefined ? undefined : brief(fromUnits(units))
        return [
          'to' in w ? names(w.to) : undefined,
          w.kind === 'out' ? placeName(w.there) : undefined,
          amount,
        ]
      }
      const { row: r } = i
      const money = r.kind === 'sent' || r.kind === 'received'
      return [
        ...[r.who && names(r.who), r.across && placeName(r.across.id), money ? undefined : named(r)],
        ...[r.amount, r.gave?.amount].map((a) => a && brief(a)),
      ]
    },
    [names],
  )
}

/** One thing that's being looked for: its picture and its name. */
function usePictured() {
  const called = useCalled()
  const names = useNames()
  return (
    part: Part,
    of: string,
    coins: Choices['coin'],
    size: number,
  ): { name: string; picture?: ReactNode } => {
    if (part === 'who') return { name: called(of), picture: <Face of={of} name={names(of)} size={size} /> }
    if (part === 'coin') {
      const code = coins.find((c) => c.id === of)?.code ?? of.split(':')[0] ?? of
      return { name: code, picture: <Logo id={of} code={code} /> }
    }
    if (part === 'month') return { name: monthName(of) }
    const { name, Icon } = KIND[of as Kind]
    return { name, picture: <Icon size={16} /> }
  }
}

export function Field({
  picked,
  words,
  has,
  inert,
  onPicked,
  onWords,
  onFilter,
}: {
  picked: Picked
  words: string
  has: Choices
  /** Its list isn't there yet. */
  inert: boolean
  onPicked: (p: Picked) => void
  onWords: (w: string) => void
  onFilter: () => void
}) {
  const field = useRef<HTMLInputElement>(null)
  const pictured = usePictured()
  const now = PARTS.flatMap((part) => (picked[part] ? [[part, picked[part]] as const] : []))
  const take = (part: Part) => {
    onPicked(without(picked, part))
    // The picture they pressed is gone. On a phone the field would bring its keyboard along, and nobody asked for that.
    if (matchMedia('(hover: hover)').matches) field.current?.focus()
  }
  return (
    <search className="ac-find" inert={inert} aria-label={t`Activity`}>
      {/* biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: the whole field is the field */}
      <div className="ac-field" onClick={(e) => e.target === e.currentTarget && field.current?.focus()}>
        <Search size={20} />
        {now.map(([part, of]) => {
          const { name, picture } = pictured(part, of, has.coin, 26)
          return (
            <button
              key={part}
              type="button"
              className="ac-pill"
              data-part={part}
              aria-label={t`${name}. Take it out`}
              onClick={() => take(part)}
            >
              {picture}
              <b dir="auto">{name}</b>
              <Close size={12} />
            </button>
          )
        })}
        <input
          ref={field}
          value={words}
          onChange={(e) => onWords(e.target.value)}
          onKeyDown={(e) => {
            const last = now.at(-1)
            // With nothing left to rub out, it rubs out the picture before it.
            if (e.key === 'Backspace' && !words && last) take(last[0])
            if (e.key === 'Enter') field.current?.blur()
          }}
          // One space, so the style can tell an empty field from a filled one.
          placeholder={now.length ? ' ' : t`Name, note or amount`}
          aria-label={t`Search by name, note, amount or address`}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="search"
        />
        {words && (
          <button
            type="button"
            className="ac-clear"
            aria-label={t`Clear`}
            onClick={() => [onWords(''), field.current?.focus()]}
          >
            <Close size={14} />
          </button>
        )}
      </div>
      <button
        type="button"
        className="ac-more"
        aria-haspopup="dialog"
        aria-label={t`Filter`}
        // Closing the drawer gives the keyboard back to what had it, and that would cover what was found.
        onClick={() => [field.current?.blur(), onFilter()]}
      >
        <Sliders size={22} />
      </button>
    </search>
  )
}

/** Beyond these they're asked for. */
const FACES = 8
const COINS = 9
/** How many months are offered when there's more than what has been read. */
const YEAR = 12

const Choice = ({
  name,
  more,
  onMore,
  children,
}: {
  name: string
  more?: number
  onMore?: () => void
  children: ReactNode
}) => (
  <section aria-label={name}>
    <header>
      <h3>{name}</h3>
      {!!more && more > 0 && <TextButton onClick={() => onMore?.()}>{t`All ${more}`}</TextButton>}
    </header>
    {children}
  </section>
)

export function Filter({
  picked,
  words,
  items,
  count,
  more,
  says,
  onPicked,
  onClose,
}: {
  picked: Picked
  words: string
  /** All of it, before anything is looked for. */
  items: readonly Item[]
  /** How many fit now. */
  count: number
  /** There's more further back that hasn't been read. */
  more: boolean
  says: (i: Item) => (string | undefined)[]
  onPicked: (p: Picked) => void
  onClose: () => void
}) {
  const { network } = useSaved()
  const { people } = useWallet()
  const pictured = usePictured()
  const [all, setAll] = useState<{ who?: boolean; coin?: boolean }>({})
  const has = useMemo(() => choices(items), [items])
  /** What would still find something, beside whatever else is picked. */
  const left = useMemo(() => {
    const of = (part: Part) => choices(items.filter(fits(without({ ...picked, words }, part), says)))
    return {
      who: new Set(of('who').who),
      coin: new Set(of('coin').coin.map((c) => c.id)),
      kind: new Set<string>(of('kind').kind),
      month: new Set(of('month').month),
    }
  }, [items, picked, words, says])
  const saved = more ? people.filter((p) => p.network === network).map((p) => p.address) : []
  const who = [...new Set([...has.who, ...saved])]
  const back = new Date()
  back.setDate(1)
  const year = more
    ? Array.from({ length: YEAR }, (_, n) => monthOf(new Date(back).setMonth(back.getMonth() - n)))
    : []
  const months = [...new Set([...has.month, ...year])].sort().reverse()

  const pick = (part: Part, of: string) =>
    onPicked(picked[part] === of ? without(picked, part) : { ...picked, [part]: of })
  const button = (part: Part, of: string, size: number) => {
    const { name, picture } = pictured(part, of, has.coin, size)
    const is = picked[part] === of
    return (
      <button
        key={of}
        type="button"
        aria-pressed={is}
        // Further back there may still be some, so only what's known to be empty can't be pressed.
        disabled={!is && !more && !left[part].has(of)}
        onClick={() => pick(part, of)}
      >
        {picture}
        <b dir="auto">{name}</b>
      </button>
    )
  }
  const some = PARTS.some((p) => picked[p])
  const shown = `${count}${more ? '+' : ''}`
  return (
    <div className="ac-filter">
      <div className="ac-parts">
        {who.length > 0 && (
          <Choice
            name={t`People`}
            more={!all.who && who.length > FACES ? who.length : 0}
            onMore={() => setAll({ ...all, who: true })}
          >
            <div className="ac-faces">
              {(all.who ? who : who.slice(0, FACES)).map((w) => button('who', w, 56))}
            </div>
          </Choice>
        )}
        {has.coin.length > 1 && (
          <Choice
            name={t`Coins`}
            more={!all.coin && has.coin.length > COINS ? has.coin.length : 0}
            onMore={() => setAll({ ...all, coin: true })}
          >
            <div className="ac-pills">
              {(all.coin ? has.coin : has.coin.slice(0, COINS)).map((c) => button('coin', c.id, 24))}
            </div>
          </Choice>
        )}
        <Choice name={t`What happened`}>
          <div className="ac-pills">
            {KINDS.filter((k) => more || has.kind.includes(k)).map((k) => button('kind', k, 18))}
          </div>
        </Choice>
        {months.length > 1 && (
          <Choice name={t`When`}>
            <div className="ac-pills">{months.map((m) => button('month', m, 0))}</div>
          </Choice>
        )}
      </div>
      <footer>
        {some && (
          <Button quiet onClick={() => onPicked({})}>
            {t`Clear`}
          </Button>
        )}
        <Button onClick={onClose}>
          {count || !more ? (
            <>
              <span className="sr-only">{t`Show ${shown}`}</span>
              <span className="ac-show" aria-hidden="true">
                <Trans>
                  Show <Digits signs={[...shown].map((is) => ({ is }))} />
                </Trans>
              </span>
            </>
          ) : (
            t`Look further back`
          )}
        </Button>
      </footer>
    </div>
  )
}

/** More than this many coins are asked for. */
const SUMS = 3
/**
 * What it all comes to. It's added up from what's listed, so while there's more to read it says how far back it goes.
 * `since`: when the oldest one that was read happened.
 */
export function Sums({
  items,
  coin,
  since,
}: {
  items: readonly Item[]
  coin?: string | undefined
  since?: number | undefined
}) {
  const hide = useHide()
  const [all, setAll] = useState(false)
  const sums = useMemo(() => totals(items, coin), [items, coin])
  const count = items.length
  if (!count) return null
  const rest = sums.length - SUMS
  const side = (units: bigint, sign: string, tone: 'in' | 'out') =>
    units > 0n ? (
      <b data-tone={tone}>{hide(ltr(`${sign}${brief(fromUnits(units))}`))}</b>
    ) : (
      <i aria-hidden="true">–</i>
    )
  const save = () => {
    const rows = items.flatMap((i) => (i.from === 'stellar' ? [i.row] : []))
    // The mark at the front tells spreadsheets it's UTF-8.
    void saveFile(
      `stillmine-${new Date().toISOString().slice(0, 10)}.csv`,
      `\ufeff${asFile(rows)}`,
      'text/csv',
    )
  }
  return (
    <section className="ac-sums" aria-label={t`What it comes to`}>
      <header>
        <p role="status">{since ? t`${count} found, back to ${day(since, 'short')}` : t`${count} found`}</p>
        <button type="button" className="sw-pill" onClick={save}>
          {t`Download`}
        </button>
      </header>
      {sums.length > 0 && (
        <table>
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">{t`Coin`}</span>
              </th>
              <th scope="col">
                {t({ message: 'In', context: 'Money that came in, over a column of amounts' })}
              </th>
              <th scope="col">
                {t({ message: 'Out', context: 'Money that went out, over a column of amounts' })}
              </th>
            </tr>
          </thead>
          <tbody>
            {(all ? sums : sums.slice(0, SUMS)).map((s) => (
              <tr key={s.coin.id}>
                <th scope="row">
                  <span>
                    <Logo {...s.coin} /> {s.coin.code}
                  </span>
                </th>
                <td>{side(s.came, '+', 'in')}</td>
                <td>{side(s.went, '−', 'out')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!all && rest > 0 && <TextButton onClick={() => setAll(true)}>{t`${rest} more`}</TextButton>}
    </section>
  )
}

/** The words they typed are marked where they stand in the list, as with a pen. */
export function useMarked(list: RefObject<HTMLElement | null>, words: string, of: unknown) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: another list is marked again
  useEffect(() => {
    const pens = typeof Highlight === 'undefined' ? undefined : CSS.highlights
    const looked = words.toLowerCase().split(/\s+/).filter(Boolean)
    if (!pens || !list.current || !looked.length) return
    const found = new Highlight()
    const walk = document.createTreeWalker(list.current, NodeFilter.SHOW_TEXT)
    while (walk.nextNode()) {
      const { currentNode: text } = walk
      const is = text.nodeValue?.toLowerCase() ?? ''
      if (!text.parentElement?.closest('.sc-row, .pk-row')) continue
      for (const w of looked) {
        const at = is.indexOf(w)
        if (at < 0) continue
        const part = new Range()
        part.setStart(text, at)
        part.setEnd(text, at + w.length)
        found.add(part)
      }
    }
    pens.set('found', found)
    return () => void pens.delete('found')
  }, [list, words, of])
}
