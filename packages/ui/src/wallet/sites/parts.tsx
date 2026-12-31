/** What every page about a site has in common: how far it gets, and coins that leave or arrive, with their logos. */
import { t } from '@lingui/core/macro'
import { ltr } from '@stillmine/core/say'
import type { SiteWho } from '@stillmine/core/server'
import type { Asked, Moves } from '@stillmine/core/sites'
import { type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useRef } from 'react'
import { Eye } from '../../icons/bold.tsx'
import { Lock } from '../../icons.tsx'
import { useMoney, useNow, useSaved, useWallet } from '../bindings.tsx'
import { useItems } from '../items.ts'
import { codeOf, itemName, Logo } from '../pieces.tsx'
import { Thumb } from '../pieces-more.tsx'
import { Ringed } from '../protection/strands.tsx'
import { type Reaches, Reaching } from './logo.tsx'
import { useSays } from './says.ts'

export interface Around {
  /** Back to where they came from. In the extension's window, that's out of it. */
  leave: () => void
  /** To another one of these, in the place of this one. */
  to: (path: string) => void
  /** While it's held, it can't be waved away. */
  hold: (held: boolean) => void
}
export const useHold = (hold: Around['hold'], held: boolean) =>
  useEffect(() => {
    hold(held)
    return () => hold(false)
  }, [hold, held])

/** One part of the way. A new one starts at its top. */
export function Stage({ is, children }: { is: string; children: ReactNode }) {
  const at = useRef<HTMLDivElement>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: another part of it is another page
  useLayoutEffect(() => {
    at.current?.closest('.sh-box, .sc')?.scrollTo(0, 0)
  }, [is])
  return (
    <div key={is} ref={at} className="ck si sh-view" data-step={is}>
      {children}
    </div>
  )
}

const TEN = 600_000
/** How much of its ten minutes is left, from 1 to 0, and so how far the ring is open. Nothing while it's closed. */
export function useOpenFor(): number {
  const { visit } = useWallet().sites ?? {}
  const now = useNow(5_000)
  if (!visit) return 0
  return visit.until ? Math.min(1, Math.max(0.05, (visit.until - now) / TEN)) : 1
}

export function Reach({ is, who, open = 0 }: { is: Reaches; who?: SiteWho | undefined; open?: number }) {
  const { owner, name } = useSaved()
  return <Reaching {...{ is, who }} to={<Ringed {...{ owner, name, open }} size={72} at={180} />} />
}

export const Says = ({ big, good, children }: { big: ReactNode; good?: boolean; children?: ReactNode }) => (
  <p className="go-says si-says" data-done={good || undefined} role="status">
    <b>{big}</b>
    {children && <span>{children}</span>}
  </p>
)

/** What being connected means. The same two lines before it, and for as long as it lasts. */
export const Sees = () => (
  <ul className="si-sees">
    <li>
      <Eye size={20} />
      {t`It sees your address and what’s on it`}
    </li>
    <li>
      <Lock size={20} />
      {t`It takes nothing until you approve it here`}
    </li>
  </ul>
)

function One({ of: m, coins, sign }: { of: Moves; coins: Asked['coins']; sign: '−' | '+' }) {
  const says = useSays(coins)(m)
  const { money } = useMoney()
  const thing = m.item !== undefined
  // Only what's theirs has a picture here. For that one it matters most.
  const { data } = useItems(thing)
  const own = data?.items.find((i) => i.collection === m.coin && i.number === m.item)
  const text = own ? itemName(own) : says.text
  const worth = says.usd === undefined ? undefined : money(says.usd)
  /** A long amount needs the whole line, so what it's worth goes under it. */
  const below = text.length > 14
  return (
    <li data-tone={sign === '+' ? 'in' : 'out'}>
      {thing ? (
        <Thumb
          key={own?.id}
          item={own ?? { collection: m.coin, id: '', number: m.item ?? '', picture: false }}
        />
      ) : (
        <Logo id={m.coin} code={says.code ?? codeOf(m.coin)} />
      )}
      <span className="si-much" data-alone={below || !worth || undefined}>
        <b style={{ '--n': text.length + 1 } as CSSProperties}>{thing ? text : ltr(`${sign}${text}`)}</b>
        {below && worth && <small>{worth}</small>}
        {says.by && <small>{t`Made by ${says.by}`}</small>}
      </span>
      {!below && worth && <small className="si-worth">{worth}</small>}
    </li>
  )
}
/** Every coin in one direction. `name`: which one that is. */
export const Moving = ({
  name,
  of,
  coins,
  sign,
}: {
  name: string
  of: Moves[]
  coins: Asked['coins']
  sign: '−' | '+'
}) =>
  of.length ? (
    <section className="si-moves">
      <h3>{name}</h3>
      <ul>
        {of.map((m) => (
          <One key={`${m.coin} ${m.item} ${m.to}`} of={m} {...{ coins, sign }} />
        ))}
      </ul>
    </section>
  ) : null
