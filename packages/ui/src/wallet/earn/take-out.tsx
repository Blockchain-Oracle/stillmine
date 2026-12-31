/** Money that comes out of one of the places to earn, back into the wallet. */
import { t } from '@lingui/core/macro'
import { clock } from '@stillmine/core/read/view'
import { useOne } from '../amount/one.ts'
import { Amount, useWhole } from '../amount/rows.tsx'
import { useHide, useHome, useMoney, useNow, useSaved } from '../bindings.tsx'
import { Top, Yes } from '../perps/foot.tsx'
import { codeOf } from '../pieces.tsx'
import { usdOf } from '../rounds/slips.ts'
import { useEarnNow } from './earn-now.ts'
import { namesOf } from './names.ts'
import type { Place } from './places.ts'
import { nameIn } from './put-in.tsx'
import { whyEarn } from './says.ts'
import { Adding, type Task, type TrayOf, Two } from './trays.tsx'
import '../market/trade.css'
import '../perps/perps.css'

const PARTS = [25, 50, 75]
/** Less than a cent isn't worth a passkey. */
const CENT = 0.01

export function TakeOut({
  place: p,
  circles,
  onTask,
  onMade,
  onClose,
  onUse,
  holds,
}: TrayOf & { place: Place; circles: string; onTask: (to: Task) => void }) {
  const { network } = useSaved()
  const { data: home } = useHome()
  const { money } = useMoney()
  const whole = useWhole()
  const hide = useHide()
  const now = useNow(10_000)
  const names = namesOf(p.id, network)
  const one = useOne({
    coin: { id: p.coin, name: nameIn(p, circles), usd: p.usd },
    free: p.left,
    quick: { parts: PARTS },
    begins: 1,
    empty: p.left <= 0n,
  })
  /** All that's theirs, and not only all that can come out now. */
  const all = one.max && p.left >= p.units
  const { units, usd } = one
  const code = codeOf(p.coin)
  const waits = !!p.from && p.from > now
  const held = !!home?.coins.some((c) => c.id === p.coin)
  const said = { usd, way: p.id, all }
  const it = useEarnNow(
    {
      key: `out ${p.id} ${one.key} ${held}`,
      held,
      only: one.over || units <= 0n || usd < CENT || waits,
      what: () =>
        units > 0n
          ? {
              ...{ kind: 'earn', does: 'take-out', coin: { id: p.coin, code } },
              // In the pool all of it goes by its amount. A vault counts in shares of its own, and those are all there are.
              amount: `${units}`,
              ...(all && { all: true }),
              ...(p.how === 'vault' && { vault: p.id as 'pot' }),
            }
          : undefined,
    },
    (id) => onMade(id, said),
  )
  holds.current = it.busy
  if (it.adding) return <Adding coin={p.coin} title={t`Taking out ${whole(usd)}`} />
  const there = money(p.worth)
  const some = p.left < p.units
  const why = waits
    ? t`It comes out from ${clock(p.from ?? 0, now)} on`
    : p.left <= 0n
      ? t`Everything is lent out right now. It comes out when somebody pays back`
      : !units
        ? t`Type an amount`
        : one.over
          ? some
            ? t`Only ${money(usdOf(p.left) * (p.usd ?? 0))} can come out now`
            : t`Only ${there} is in there`
          : usd < CENT
            ? t`At least ${money(CENT)}`
            : undefined
  const left = p.units - units
  return (
    <div className="or lv-add ea-tray">
      <Top
        {...(p.how !== 'look' && p.open
          ? {}
          : { title: p.id === 'pot' ? t`Take out of the pot` : t`Take out of ${names.name}` })}
        busy={it.busy}
        onClose={onClose}
      >
        {p.how !== 'look' && p.open && (
          <Two
            now="out"
            of={[
              ['in', t`Put in`],
              ['out', t`Take out`],
            ]}
            off={it.busy}
            onPick={onTask}
          />
        )}
      </Top>
      <Amount onUse={onUse} {...one.rows(t`${hide(there)} is in there`)} />
      <dl className="or-lines">
        <div>
          <dt>{t`Still in there`}</dt>
          <dd>{all || left <= 0n ? t`Nothing` : hide(money(usdOf(left) * (p.usd ?? 0)))}</dd>
        </div>
        <div>
          <dt>{t`Back in your wallet`}</dt>
          <dd>{t`Right away`}</dd>
        </div>
      </dl>
      <Yes
        now={it}
        tone="ink"
        {...{ why, whyOf: whyEarn }}
        says={all ? t`Slide to take it all out` : t`Slide to take out ${whole(usd)}`}
      />
    </div>
  )
}
