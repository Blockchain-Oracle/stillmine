/** Money that goes into one of the places to earn. */
import { t } from '@lingui/core/macro'
import { SWAP } from '@stillmine/core/config'
import { ltr, percent } from '@stillmine/core/say'
import { useEffect } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { Button } from '../../parts.tsx'
import { useGoes } from '../amount/pays.ts'
import { Amount, useWhole } from '../amount/rows.tsx'
import { useMoney, useSaved } from '../bindings.tsx'
import { Top, Yes } from '../perps/foot.tsx'
import { codeOf } from '../pieces.tsx'
import { useEarnNow } from './earn-now.ts'
import { namesOf } from './names.ts'
import type { Place } from './places.ts'
import { whyEarn } from './says.ts'
import { DOLLAR, paidWith, type Task, type TrayOf, Two } from './trays.tsx'
import '../market/trade.css'
import '../perps/perps.css'

const QUICK = [10, 50, 100]
/** What a coin that only goes into one place is called there. */
export const nameIn = (p: Pick<Place, 'coin' | 'how' | 'way'>, circles: string) =>
  p.coin === 'native'
    ? 'Lumens'
    : p.coin === circles
      ? 'USD Coin'
      : p.coin.startsWith('EURC:')
        ? 'Euro Coin'
        : p.way.by === 'noether'
          ? t`Noether’s own dollar`
          : t`Blend’s own dollar`

export function PutIn({
  place: p,
  circles,
  onTask,
  onSum,
  onMade,
  onClose,
  onUse,
  holds,
}: TrayOf & {
  place: Place
  /** Circle's own dollar on this network. */
  circles: string
  onTask: (to: Task) => void
  /** What they're typing, in dollars, so the page counts with it. */
  onSum: (usd: number | undefined) => void
}) {
  const { network } = useSaved()
  const { online } = useAround()
  const { money } = useMoney()
  const whole = useWhole()
  const [, go] = useLocation()
  const names = namesOf(p.id, network)
  const pot = p.id === 'pot'
  const pays = useGoes({
    own: { id: p.coin, name: nameIn(p, circles), usd: p.usd },
    quick: QUICK,
    least: DOLLAR,
  })
  const { puts, usd } = pays
  const year = p.rate === undefined ? undefined : usd * p.rate
  const small = usd < 0.995
  const it = useEarnNow(
    {
      key: `in ${p.id} ${pays.key}`,
      held: true,
      only: pays.empty || !pays.ready || pays.over || small || !p.open,
      what: () =>
        puts > 0n
          ? {
              ...{
                kind: 'earn',
                does: 'lend',
                coin: { id: p.coin, code: codeOf(p.coin) },
                amount: `${puts}`,
              },
              ...(p.how === 'vault' && { vault: p.id as 'pot' }),
              ...paidWith(pays.pays, SWAP.usual),
            }
          : undefined,
    },
    (id) => onMade(id, { usd, way: p.id, ...(year !== undefined && !pot && { year }) }),
  )
  holds.current = it.busy
  const told = pays.ready ? usd : undefined
  useEffect(() => onSum(told), [told, onSum])
  useEffect(() => () => onSum(undefined), [onSum])

  const why = !p.open
    ? t`It takes nothing in right now`
    : !pays.ready
      ? undefined
      : !usd
        ? t`Type an amount`
        : pays.over
          ? t`You have ${pays.most}`
          : small
            ? t`At least ${whole(1)}`
            : undefined
  const loses = pot && year !== undefined && year < 0
  return (
    <div className="or lv-add ea-tray">
      <Top
        {...(p.units > 0n ? {} : { title: pot ? t`Put in the pot` : t`Put in ${names.at}` })}
        busy={it.busy}
        onClose={onClose}
      >
        {p.units > 0n && (
          <Two
            now="in"
            of={[
              ['in', t`Put in`],
              ['out', t`Take out`],
            ]}
            off={it.busy}
            onPick={onTask}
          />
        )}
      </Top>
      <Amount onUse={onUse} {...pays.rows(it.answer?.pays?.costs)} />
      {!pays.list && (
        <>
          <dl className="or-lines">
            {(year !== undefined || !pot) && (
              <div>
                <dt>{pot ? t`At its pace so far` : t`In a year`}</dt>
                <dd {...(loses && { 'data-bad': '' })}>
                  {year === undefined
                    ? '—'
                    : !usd
                      ? ltr(percent(p.rate ?? 0))
                      : pot
                        ? t`${ltr(`${loses ? '−' : '+'}${money(Math.abs(year))}`)} a year`
                        : t`about ${ltr(`+${money(year)}`)}`}
                </dd>
              </div>
            )}
            {pot && (
              <div>
                <dt>{t`You can lose`}</dt>
                <dd data-bad="">{usd ? t`all ${whole(usd)}` : t`all of it`}</dd>
              </div>
            )}
            {p.keeps > 0 && (
              <div>
                <dt>{t`It keeps`}</dt>
                <dd>{t`${ltr(percent(p.keeps))} in, ${ltr(percent(p.keeps))} out`}</dd>
              </div>
            )}
            <div>
              <dt>{t`Getting it back`}</dt>
              <dd>{p.way.by === 'noether' ? t`After half an hour` : t`Any time`}</dd>
            </div>
          </dl>
          {pays.empty ? (
            <Button disabled={!online} onClick={() => go('/add', { state: { from: '/earn' } })}>
              {t`Add money to earn`}
            </Button>
          ) : (
            <Yes
              now={it}
              {...{ why, whyOf: whyEarn }}
              says={t`Slide to put in ${whole(usd)}`}
              tone={pot ? 'out' : 'in'}
              onYes={pays.stays}
            />
          )}
        </>
      )}
    </div>
  )
}
