/** Explore's lists: coins, what stands for something in the real world, and what pays. */
import { plural, t } from '@lingui/core/macro'
import { inOrder, isCoinKind, type Kind, type Order, type Thing } from '@stillmine/core/market'
import { Onward, Sorted, Star } from '../../icons/bold-market.tsx'
import { useMoney, useSaved, useStars } from '../bindings.tsx'
import { useKept } from '../frame.tsx'
import { MOST, onlyPerp, perpOf, perpsOf } from '../perps/at.ts'
import { timesOf } from '../perps/words.ts'
import { type As, type Listing, PriceRow, paying, RateRow } from './row.tsx'
import { Subs } from './words.tsx'

type Has = Listing & { things: readonly Thing[] }

const ORDERS: readonly Order[] = ['volume', 'change', 'held']
/** Nobody holds a perp. */
const PERPS: readonly Order[] = ['volume', 'change']
const inAll = (n: number) => t`${n} in all`
/** What the list is ordered by. Every press takes the next. */
function useOrder(all = ORDERS): [Order, () => void] {
  const [by, setBy] = useKept<Order>('order', 'volume')
  return [by, () => setBy(all[(all.indexOf(by) + 1) % all.length] as Order)]
}
const saysOrder = (by: Order) =>
  by === 'change' ? t`Moved most` : by === 'held' ? t`Most held` : t`Most traded`
const Count = ({ many, by, onNext }: { many: string; by: Order; onNext: () => void }) => (
  <div className="ex-count">
    <span>{many}</span>
    <button type="button" onClick={onNext}>
      {saysOrder(by)}
      <Sorted size={16} />
    </button>
  </div>
)

const Rows = ({ things, ...list }: Has & { by: Order; as?: As; alike?: boolean }) => (
  <ul>
    {inOrder(things, list.by).map((it) => (
      <PriceRow key={it.id} of={it} {...list} />
    ))}
  </ul>
)
const Head = ({ name, side }: { name: string; side?: string | number }) => (
  <div className="hm-title">
    <h2>{name}</h2>
    {side !== undefined && <span>{side}</span>}
  </div>
)

type Coins = 'all' | 'star' | 'on' | 'meme' | 'new'
export function CoinsList({ things, ...list }: Has) {
  const [sub, setSub] = useKept<Coins>('sub', 'all')
  const [by, next] = useOrder()
  const [stars] = useStars()
  const coins = things.filter((it) => isCoinKind(it.kind))
  const fresh = coins.filter((it) => it.fresh)
  const all: [Coins, string][] = [
    ['all', t`All`],
    ['star', t`Starred`],
    ['on', t`On Stellar`],
    ['meme', t`Memecoins`],
    // Nobody presses a word that has nothing behind it.
    ...(fresh.length ? [['new', t`New`] as [Coins, string]] : []),
  ]
  const { network } = useSaved()
  const [on, look] = [coins.filter((it) => it.on), coins.filter((it) => !it.on && !onlyPerp(network, it))]
  const perps = coins.filter((it) => perpOf(network, it))
  const starred = things.filter((it) => stars.includes(it.id))
  const some = {
    ...{ all: coins, star: starred, on, new: fresh },
    // Dogecoin began it all, whatever the lists call it.
    meme: coins.filter((it) => it.kind === 'meme' || it.id === 'DOGE'),
  }[sub]
  return (
    <>
      <Subs name={t`Which coins`} all={all} now={sub} onPick={setSub} />
      {sub === 'star' && !starred.length ? (
        <div className="ex-none">
          <Star size={30} />
          <b>{t`Nothing starred yet`}</b>
          <p>{t`Hold any row to star it. It then stands here and on Home.`}</p>
        </div>
      ) : (
        <>
          <Count
            many={
              sub === 'star' ? inAll(some.length) : plural(some.length, { one: '# coin', other: '# coins' })
            }
            by={by}
            onNext={next}
          />
          {sub === 'all' ? (
            <>
              <section>
                <Head name={t`On Stellar`} side={on.length} />
                <Rows things={on} by={by} {...list} />
              </section>
              {perps.length > 0 && (
                <section>
                  <Head name={t`Perps, up to ${timesOf(MOST)}`} side={perps.length} />
                  <Rows things={perps} by={by} as="perp" alike {...list} />
                </section>
              )}
              {look.length > 0 && (
                <section>
                  <Head name={t`To watch`} side={look.length} />
                  <Rows things={look} by={by} {...list} />
                </section>
              )}
            </>
          ) : (
            <section>
              <Rows things={some} by={by} {...list} />
            </section>
          )}
        </>
      )}
    </>
  )
}

/** Every coin they can go long or short on. */
export function PerpsList({ things, ...list }: Has) {
  const [by, next] = useOrder(PERPS)
  const perps = perpsOf(things).map(({ it }) => it)
  const most = timesOf(MOST)
  return (
    <>
      <Count
        many={plural(perps.length, { one: `# coin, up to ${most}`, other: `# coins, up to ${most}` })}
        by={by}
        onNext={next}
      />
      <section>
        <Rows things={perps} by={by} as="perp" alike {...list} />
      </section>
    </>
  )
}

const REAL: readonly Kind[] = ['bill', 'cash', 'metal', 'stock', 'fund', 'index', 'pre']
const saysKind = (k: Kind) =>
  k === 'bill'
    ? t`Treasuries`
    : k === 'cash'
      ? t`Currencies`
      : k === 'metal'
        ? t`Gold and oil`
        : k === 'stock'
          ? t`Stocks`
          : k === 'fund'
            ? t`Funds`
            : k === 'index'
              ? t`Indices`
              : t`Pre-IPO`
/** So many of each stand under "All". */
const FEW = 3
export function RealList({ things, ...list }: Has) {
  const [sub, setSub] = useKept<'all' | Kind>('sub', 'all')
  const [by, next] = useOrder()
  const of = (k: Kind) => things.filter((it) => it.kind === k)
  const rows = (k: Kind, most?: number) =>
    k === 'bill' ? (
      <ul>
        {/* One that pays nothing we can stand behind is a price like any other. */}
        {[...paying(of(k)), ...of(k).filter((it) => !it.rate)]
          .slice(0, most)
          .map((it) =>
            it.rate ? (
              <RateRow key={it.id} of={it} {...list} />
            ) : (
              <PriceRow key={it.id} of={it} by={by} {...list} />
            ),
          )}
      </ul>
    ) : (
      <Rows things={most ? inOrder(of(k), by).slice(0, most) : of(k)} by={by} {...list} />
    )
  const kinds = REAL.filter((k) => of(k).length)
  return (
    <>
      <Subs
        name={t`Which real assets`}
        all={[['all', t`All`], ...kinds.map((k) => [k, saysKind(k)] as const)]}
        now={sub}
        onPick={setSub}
      />
      {sub === 'all' ? (
        kinds.map((k) => {
          const many = of(k).length
          return (
            <section key={k}>
              <div className="hm-title">
                <h2>{saysKind(k)}</h2>
                {many > FEW && (
                  <button type="button" onClick={() => setSub(k)}>
                    {t`All ${many}`}
                    <Onward size={14} />
                  </button>
                )}
              </div>
              {rows(k, FEW)}
            </section>
          )
        })
      ) : (
        <>
          {sub !== 'bill' && <Count many={inAll(of(sub).length)} by={by} onNext={next} />}
          <section>{rows(sub)}</section>
        </>
      )}
    </>
  )
}

/** Dollars somebody might put in. */
const PUTS = ['100', '1000', '10000'] as const
export function EarnList({ things, ...list }: Has) {
  const { money } = useMoney()
  const [put, setPut] = useKept<(typeof PUTS)[number]>('put', '1000')
  const whole = (n: string) => money(Number(n)).replace(/[.,]00(?!\d)/, '')
  const sum = whole(put)
  return (
    <>
      <Subs name={t`How much`} all={PUTS.map((n) => [n, whole(n)] as const)} now={put} onPick={setPut} />
      <section>
        <Head name={t`What ${sum} earns in a year`} />
        <ul>
          {paying(things).map((it) => (
            <RateRow key={it.id} of={it} put={Number(put)} {...list} />
          ))}
        </ul>
      </section>
    </>
  )
}
