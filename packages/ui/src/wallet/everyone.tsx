/**
 * Everybody they know, by their faces, whoever it was last with first. One field finds them by name or address, and
 * shows whose an address is when it's pasted. On People's own page, and on a computer on Home too.
 */
import { t } from '@lingui/core/macro'
import { meant } from '@stillmine/core/people/typed'
import { plain } from '@stillmine/core/read/find'
import { ltr } from '@stillmine/core/say'
import { short } from '@stillmine/core/words'
import { type CSSProperties, useMemo, useRef } from 'react'
import { Plus, Search } from '../icons/bold.tsx'
import { Close } from '../icons/bold-more.tsx'
import { Link } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { Anyone } from './anyone.tsx'
import { useHide, useHome, useNames, useSaved, useWallet } from './bindings.tsx'
import { Face } from './face.tsx'
import { useKept, useOpen } from './frame.tsx'
import { type Mark, useLastPeople, useMoves } from './over-time.ts'
import { brief, codeOf } from './pieces.tsx'
import './swap/swap.css'
import './send/send.css'
import './everyone.css'

/** Fewer than this leave most of the page white, so it shows who else can be here. */
const FEW = 4

export interface Someone {
  of: string
  name?: string | undefined
  star?: string | undefined
  /** The last thing between them. */
  last?: Mark | undefined
}
export function useEveryone() {
  const { data: home } = useHome()
  const moves = useMoves(home)
  const met = useLastPeople(moves.data, home?.prices, Number.POSITIVE_INFINITY)
  const { people } = useWallet()
  const { network } = useSaved()
  const all = useMemo(() => {
    const saved = new Map(people.filter((p) => p.network === network).map((p) => [p.address, p]))
    const seen = met.flatMap((last): Someone[] => {
      if (!last.who) return []
      const p = saved.get(last.who)
      saved.delete(last.who)
      return [{ of: last.who, name: p?.name ?? last.name, star: p?.star, last }]
    })
    const rest = [...saved.values()].sort((a, b) => a.name.localeCompare(b.name))
    return [...seen, ...rest.map((p): Someone => ({ of: p.address, name: p.name, star: p.star }))]
  }, [met, people, network])
  // Who it was last with decides the order, so nobody is shown before that's known.
  return { all, waits: moves.isLoading }
}

export function Everyone() {
  const { all, waits } = useEveryone()
  const names = useNames()
  const open = useOpen()
  const field = useRef<HTMLInputElement>(null)
  const [words, setWords] = useKept('who', '')
  const is = meant(words)
  const add = () => open('/people/new')
  if (waits)
    return (
      <ul className="ev-wall" role="status" aria-label={t`Loading`}>
        {[...'abcdef'].map((k) => (
          <li key={k}>
            <span className="ghost ev-face" />
            <span className="ghost" />
          </li>
        ))}
      </ul>
    )
  if (!all.length)
    return (
      <div className="ev-none">
        <Anyone />
        <h2>{t`Save anyone on Stellar`}</h2>
        <p>{t`Whatever wallet they use. Then pay them by name.`}</p>
        <Button onClick={add}>{t`Add someone`}</Button>
      </div>
    )
  const whose = is.is === 'address' ? is.to : is.is === 'link' && is.link.kind === 'ask' ? is.link.ask.to : ''
  const typed = plain(words.trim())
  const found = whose
    ? [all.find((x) => x.of === whose) ?? { of: whose, name: names(whose) }]
    : all.filter((x) => [x.name, x.star, x.of].some((s) => s && plain(s).includes(typed)))
  const star = is.is === 'star' && !found.length ? is.name : undefined
  const none = !found.length && !star
  const only = found.length === 1 ? found[0] : undefined
  const see = (x: Someone) => open(`/people/${x.of}`)
  const look = () => star && open('/people/new', { typed: star })
  return (
    <div className="sw ev">
      <form
        className="wh-field"
        onSubmit={(e) => {
          e.preventDefault()
          if (only) see(only)
          else look()
        }}
      >
        <Search size={20} />
        <input
          ref={field}
          value={words}
          onChange={(e) => setWords(e.target.value)}
          placeholder={t`Address or name`}
          aria-label={t`Address or name`}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
        />
        {words ? (
          <button
            type="button"
            className="sh-round"
            aria-label={t`Clear`}
            onClick={() => [setWords(''), field.current?.focus()]}
          >
            <Close size={16} />
          </button>
        ) : (
          'clipboard' in navigator &&
          'readText' in navigator.clipboard && (
            <button
              type="button"
              className="sw-pill"
              onClick={async () => {
                const got = await navigator.clipboard.readText().catch(() => '')
                if (got) setWords(got.trim())
                else field.current?.focus()
              }}
            >
              {t`Paste`}
            </button>
          )
        )}
      </form>
      {none ? (
        <div className="ev-none" role="status">
          <p>
            {is.is === 'search'
              ? t`Nobody here with that name.`
              : is.is === 'part' && !is.wrong
                ? t`Nobody here with that address.`
                : t`That isn’t a Stellar address.`}
          </p>
          {is.is === 'search' && <Button quiet onClick={add}>{t`Add someone`}</Button>}
        </div>
      ) : (
        <ul className="ev-wall">
          {found.map((x) => (
            <Tile key={x.of} of={x} onPress={() => see(x)} />
          ))}
          {star && (
            <li>
              <button type="button" onClick={look}>
                <span className="ev-face ev-empty">
                  <Link size={28} />
                </span>
                <b>
                  {star.split('*')[0]}*<wbr />
                  {star.split('*')[1]}
                </b>
                <small>{t`Look them up`}</small>
              </button>
            </li>
          )}
          {!words && (
            <li>
              <button type="button" onClick={add}>
                <span className="ev-face ev-empty">
                  <Plus size={26} />
                </span>
                <b>{t`Add someone`}</b>
              </button>
            </li>
          )}
        </ul>
      )}
      {all.length < FEW && !words && (
        <div className="ev-more">
          <Anyone />
          <p>{t`Anyone on Stellar, whatever wallet they use.`}</p>
        </div>
      )}
    </div>
  )
}

function Tile({ of: x, onPress }: { of: Someone; onPress: () => void }) {
  const hide = useHide()
  const { last } = x
  const sum = last ? `${last.worth < 0 ? '−' : '+'}${hide(brief(last.amount))} ${codeOf(last.coin)}` : ''
  return (
    <li>
      <button type="button" onClick={onPress}>
        <Face of={x.of} name={x.name} size={88} />
        <b data-plain={!x.name || undefined}>{x.name ?? short(x.of)}</b>
        {last ? (
          <small
            data-tone={last.worth < 0 ? 'out' : 'in'}
            style={{ '--letters': sum.length } as CSSProperties}
          >
            {ltr(sum)}
          </small>
        ) : (
          <small>{x.star ?? (x.name ? short(x.of) : t`Not saved`)}</small>
        )}
      </button>
    </li>
  )
}
