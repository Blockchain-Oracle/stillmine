/** What's theirs, on Home: how it's split between the places it can be in, and what's in the one they picked. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { type Held, type Pooled, worth } from '@stillmine/core/read/holdings'
import type { Home } from '@stillmine/core/read/home'
import type { Mine as Sums } from '@stillmine/core/read/mine'
import { ltr, percent } from '@stillmine/core/say'
import { type CSSProperties, Suspense, useRef } from 'react'
import { laterWords, withWords } from '../language.tsx'
import { useHide, useLends, useMoney, useSaved } from './bindings.tsx'
import { lentAt } from './earn/at.ts'
import { useKept, useOpen } from './frame.tsx'
import { useSorted } from './items.ts'
import { later } from './later.tsx'
import { CoinLine, PoolLine, Waiting } from './pieces.tsx'
import type { useRides } from './rides.ts'
import { useSlide } from './slide.ts'

/** Their collectibles. They come a moment after Home, before anyone can press the word. */
export const Wall = later(withWords(() => import('./wall.tsx').then((m) => m.Wall), laterWords))

/** Their open trades and bets. */
const Riding = later(withWords(() => import('./riding.tsx').then((m) => m.Riding), laterWords))

type Listed = 'coins' | 'earning' | 'trades' | 'items'
interface One {
  id: Listed
  name: string
  /** What it's worth, or how many there are. */
  says: string
  /** In dollars. Collectibles have no price. */
  usd?: number | undefined
}

export function Mine({
  every,
  shown,
  there,
  mine,
  rides,
  prices,
  away,
}: {
  /** Everything they hold. Missing while it's being read. */
  every: readonly Held[] | undefined
  /** What of that isn't put away, the most first. */
  shown: readonly Held[] | undefined
  there: readonly Pooled[]
  mine: Sums | undefined
  rides: ReturnType<typeof useRides>
  prices: Home['prices'] | undefined
  /** Coins they put away. The total still counts them. */
  away: readonly Held[]
}) {
  const { money } = useMoney()
  const hide = useHide()
  const open = useOpen()
  const { network } = useSaved()
  const lends = useLends()
  const { shown: items } = useSorted()
  const [seeing, setSeeing] = useKept<Listed>('seeing', 'coins')
  const says = (usd: number | undefined) => (usd === undefined ? '—' : hide(money(usd).replace('-', '−')))
  const all: One[] = [
    { ...{ id: 'coins', name: t`Coins`, says: says(mine?.of.coins) }, usd: mine?.of.coins },
    ...(there.length
      ? [
          {
            id: 'earning' as const,
            // What they owe isn't earning, and it's taken off here.
            name: there.some((p) => p.as === 'owed') ? t`Loans` : t`Earning`,
            says: says(mine?.of.earning),
            usd: mine?.of.earning,
          },
        ]
      : []),
    ...(rides.many
      ? [
          {
            id: 'trades' as const,
            name: t({ message: 'Trades', context: 'Their own' }),
            says: says(mine?.of.trades),
            usd: mine?.of.trades,
          },
        ]
      : []),
    ...(items.length ? [{ id: 'items' as const, name: t`Collectibles`, says: `${items.length}` }] : []),
  ]
  const is = all.find((one) => one.id === seeing) ?? (all[0] as One)
  return (
    <section className="hm-mine" aria-label={t`What you have`}>
      {all.length > 1 ? (
        <>
          <Split all={all} is={is} />
          <Parts all={all} is={is.id} onPick={setSeeing} />
        </>
      ) : (
        <div className="hm-title">
          <h2>{is.name}</h2>
        </div>
      )}
      <div key={is.id} className="hm-list">
        {is.id === 'items' ? (
          <Suspense>
            <Wall />
          </Suspense>
        ) : is.id === 'trades' ? (
          <Suspense>
            <Riding of={rides} />
          </Suspense>
        ) : is.id === 'earning' ? (
          <ul>
            {there.map((p) => (
              <li key={p.as + p.id + (p.vault ?? '')}>
                <button
                  type="button"
                  className="sc-row"
                  onClick={() =>
                    p.as === 'lent'
                      ? open(`/way/${p.vault ?? lentAt(network, p.id)}`)
                      : open('/earn', { half: 'borrow', asks: Date.now() })
                  }
                >
                  <PoolLine of={p} day={prices?.[p.id]?.day} />
                </button>
              </li>
            ))}
          </ul>
        ) : every ? (
          <ul>
            {shown?.map((h) => (
              <li key={h.id} data-coin={h.id}>
                <button type="button" className="sc-row" onClick={() => open(`/coin/${h.id}`)}>
                  <CoinLine of={h} day lends={lends(h.id)} />
                </button>
              </li>
            ))}
            <Hidden of={away} />
          </ul>
        ) : (
          <Waiting label={t`Loading your coins`} of={[124, 56, 88]} />
        )}
      </div>
    </section>
  )
}

/** One bar for all of it, and how much of it the picked part is. */
function Split({ all, is }: { all: One[]; is: One }) {
  const parts = all.filter((one) => (one.usd ?? 0) > 0)
  const total = parts.reduce((n, one) => n + (one.usd ?? 0), 0)
  if (parts.length < 2) return null
  return (
    <div className="hm-split" aria-hidden="true">
      {parts.map((one) => (
        <i
          key={one.id}
          data-on={one.id === is.id || undefined}
          style={{ flexGrow: (one.usd ?? 0) / total } as CSSProperties}
        />
      ))}
      <em>{is.usd && is.usd > 0 ? ltr(percent(is.usd / total, 0)) : ''}</em>
    </div>
  )
}

/** The words over the list, each with what it comes to. One pill slides under them. */
function Parts({ all, is, onPick }: { all: One[]; is: Listed; onPick: (id: Listed) => void }) {
  const box = useRef<HTMLFieldSetElement>(null)
  useSlide(box, '[aria-pressed="true"]', is + all.map((one) => one.name + one.says).join())
  return (
    <fieldset ref={box} className="hm-parts" aria-label={t`What you have`}>
      <i />
      {all.map((one) => (
        <button key={one.id} type="button" aria-pressed={one.id === is} onClick={() => onPick(one.id)}>
          {one.name}
          <b>{one.says}</b>
        </button>
      ))}
    </fieldset>
  )
}

/** Coins they put away. The total above still counts them. */
function Hidden({ of }: { of: readonly Held[] }) {
  const { money } = useMoney()
  const hide = useHide()
  const open = useOpen()
  const usd = worth(of)
  if (!of.length) return null
  return (
    <li>
      <button type="button" className="wl-extra" onClick={() => open('/settings/hidden')}>
        <Trans>{of.length} hidden</Trans>
        <span>
          {!!usd && `· ${hide(money(usd))} `}· <u>{t`Show`}</u>
        </span>
      </button>
    </li>
  )
}
