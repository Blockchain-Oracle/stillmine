/** Earn: what they lent and what it brings, what they borrowed and what that takes, and what anyone new wants to know. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { LEND } from '@stillmine/core/config'
import { hasLent, hasLoan, hasPutDown, isClose, type PoolCoin, soldAt } from '@stillmine/core/earn/check'
import { fromUnits } from '@stillmine/core/money'
import { holdings, pooled, worth } from '@stillmine/core/read/holdings'
import { clock } from '@stillmine/core/read/view'
import { locale, ltr, percent } from '@stillmine/core/say'
import { FIX, WHY } from '@stillmine/core/words'
import type { ReactNode } from 'react'
import { useAround } from '../../data.tsx'
import { ArrowDown, ArrowUp, ChevronRight, Globe, type Icon, Percent, Plus } from '../../icons.tsx'
import { useHome, useListed, useMoney, usePool, useSaved, useWallet } from '../bindings.tsx'
import { Act, Coins, Cross } from '../drawn.tsx'
import { Title, useOpen } from '../frame.tsx'
import { type Need, One, Place } from '../need.tsx'
import { brief, codeOf, exact, Fact, Facts, Logo, Soon, Unread, Waiting } from '../pieces.tsx'
import { useStands } from '../protection/own.tsx'
import { Money, Scene } from '../scene.tsx'
import { writeEarn } from './draft.ts'
import { closeToSale, useLoan, useRewards } from './loan.ts'
import { useToday, useYearly } from './says.ts'
import { act, DO, type Does } from './words.ts'

const XLM = 'native'
const MARK: Partial<Record<Does, Icon>> = {
  ...{ lend: Percent, 'take-out': ArrowDown, borrow: Plus, 'pay-back': ArrowUp, 'take-back': ArrowDown },
}
/** A hundred of a coin, to say what it brings to somebody who has none. */
const HUNDRED = 1_000_000_000n
const about = (units: bigint, coin: string) => ltr(`${brief(fromUnits(units))}\u00a0${codeOf(coin)}`)
const many = (units: bigint, coin: string) => ltr(`${exact(units)}\u00a0${codeOf(coin)}`)

export function EarnPage({ top }: { top: ReactNode }) {
  const { id, network } = useSaved()
  const { actions } = useWallet()
  const { data: home } = useHome()
  const q = usePool(true)
  const pool = q.data
  const { online, now } = useAround()
  const { money } = useMoney()
  const state = useStands()
  const open = useOpen()
  const { units: extra } = useRewards()
  const loans = hasLoan(pool)
  const { loan, sides, borrows } = useLoan(loans)
  const list = home ? holdings(home, actions) : []
  const { lends, reward } = LEND[network]
  const start = (does: Does, coin?: string) => {
    writeEarn(id, { does, amount: '', all: undefined, of: undefined, ...(coin && { coin }) })
    open(`/earn/${does}`)
  }

  const lent = pooled(pool?.mine, home?.prices ?? {}).filter((p) => p.as === 'lent')
  const total = worth(lent)
  const inPool = worth(pooled(pool?.mine, home?.prices ?? {}).filter((p) => p.as === 'down'))
  const has = (coin: string) => list.find((h) => h.id === coin)?.free ?? 0n
  /** The coin this is about for them: what they lent most of, or what they could lend. */
  const main =
    [...lent].sort((a, b) => (b.usd ?? 0) - (a.usd ?? 0))[0]?.id ?? lends.find((c) => has(c) > 0n) ?? lends[0]
  const of = (coin?: string) => pool?.coins.find((c) => c.id === coin)
  const [coin, dollars] = [of(main), of(borrows)]
  /** What all of it brings in a year. Each coin has a rate of its own. */
  const gets = lent.every((l) => l.usd !== undefined)
    ? lent.reduce((sum, l) => sum + (l.usd ?? 0) * (of(l.id)?.lends ?? 0), 0)
    : undefined
  const shut = !!pool && (pool.status > 3 || !coin?.open)

  const field =
    !pool || !coin
      ? {
          above: '',
          held:
            q.isError || !online ? (
              <p className="sc-money">—</p>
            ) : (
              <span className="ghost sc-waits" role="status" aria-label={t`Reading the pool`} />
            ),
          chip: '',
        }
      : hasLent(pool)
        ? {
            above: t`Lent`,
            held:
              total === undefined ? (
                <Coins amount={brief(fromUnits(lent[0]?.units ?? 0n))} code={lent[0]?.code ?? ''} />
              ) : (
                <Cross of={money(total)}>
                  <Money usd={total} />
                </Cross>
              ),
            chip:
              lent.length > 1 && gets !== undefined
                ? t`About ${money(gets)} a year, today`
                : t`${percent(coin.lends)} a year today`,
          }
        : loans
          ? {
              above: t`Borrowed`,
              held: <Coins amount={brief(fromUnits(loan.owed))} code={codeOf(borrows)} />,
              chip: dollars ? t`Costs ${percent(dollars.borrows)} a year today` : '',
            }
          : hasPutDown(pool)
            ? {
                above: t`Put down`,
                held: <Coins amount={brief(fromUnits(loan.down))} code="XLM" />,
                chip: inPool === undefined ? '' : money(inPool),
              }
            : {
                above: t`Lend ${coin.code}, and earn`,
                held: <Rate of={coin.lends} />,
                chip: t`a year today. It moves`,
              }

  const may = !!pool && !!home && online
  /** What this person most likely came for goes first. The rest is in the list below. */
  const acts: Does[] = hasLent(pool)
    ? ['lend', 'take-out', loans ? 'pay-back' : 'borrow']
    : loans
      ? ['pay-back', 'borrow', 'lend']
      : hasPutDown(pool)
        ? ['take-back', 'lend', 'borrow']
        : ['lend', 'borrow']
  /** The pool takes no more XLM. What stands behind a loan can't grow then, so paying back is the way. */
  const noMore = !!pool && (pool.status > 3 || !of('native')?.open)
  const cant = (does: Does) =>
    !may ||
    (does === 'lend' && shut) ||
    (does === 'put-down' && noMore) ||
    (does === 'borrow' && pool.status > 1)
  const need: Need | undefined =
    loans && sides && isClose(loan, sides)
      ? { ...closeToSale(), go: () => start(noMore ? 'pay-back' : 'put-down') }
      : extra
        ? {
            ...{ id: 'rewards', go: '/earn/collect', mark: <Logo id={reward} code={codeOf(reward)} /> },
            ...{ title: t`Collect ${about(extra, reward)}`, text: t`The pool pays this on top` },
          }
        : undefined

  return (
    <Scene
      {...{ state, top }}
      above={field.above}
      held={field.held}
      says={field.chip}
      acts={acts.map((does, n) => (
        <Act
          key={does}
          Icon={MARK[does] ?? Percent}
          main={!n}
          disabled={cant(does)}
          onPress={() => start(does, does === 'lend' || does === 'take-out' ? main : undefined)}
        >
          {act(does)}
        </Act>
      ))}
    >
      <Title className="sr-only">{t`Earn`}</Title>
      {!pool ? (
        q.isError || !online ? (
          <Unread online={online} busy={q.isFetching} onAgain={() => q.refetch()} />
        ) : (
          <Waiting label={t`Reading the pool`} of={[132, 120, 126]} />
        )
      ) : (
        <>
          <Place id={need?.id}>{need && <One of={need} />}</Place>
          {!online && (
            <p className="sc-say">{`${t`You’re offline`}. ${t`This is from ${clock(q.dataUpdatedAt, now)}`}.`}</p>
          )}
          <div className="sc-lists">
            {/* Somebody who only borrowed came for that. */}
            {acts[0] !== 'lend' && <Loans onStart={start} {...{ acts, cant }} />}
            <Lending
              coin={coin}
              {...{ lent, gets }}
              free={main ? has(main) : 0n}
              shut={shut}
              onOut={(c) => start('take-out', c)}
            />
            {acts[0] === 'lend' && <Loans onStart={start} {...{ acts, cant }} />}
            <section>
              <h2 className="sc-head">{t`Somewhere else?`}</h2>
              <button type="button" className="sc-row" onClick={() => open('/sites')}>
                <span className="sc-mark">
                  <Globe size={20} />
                </span>
                <span className="sc-what">
                  <b>{t`Use another Stellar site`}</b>
                  <small>{t`With this same address`}</small>
                </span>
                <ChevronRight size={20} />
              </button>
            </section>
          </div>
        </>
      )}
    </Scene>
  )
}

/** As big as money, because it's the one number somebody new came for. */
function Rate({ of }: { of: number }) {
  const parts = new Intl.NumberFormat(locale(), {
    style: 'percent',
    ...{ minimumFractionDigits: 1, maximumFractionDigits: 1 },
  }).formatToParts(of)
  return (
    <p className="sc-money">
      <span className="sr-only">{percent(of)}</span>
      <span dir="ltr" aria-hidden="true">
        {parts
          .filter((p) => !['percentSign', 'literal'].includes(p.type))
          .map((p) => p.value)
          .join('')}
        <i>%</i>
      </span>
    </p>
  )
}

/** The four things anyone wants to know first: how much, who has it, when it's back, and what can go wrong. */
function Lending({
  coin: c,
  lent,
  gets,
  free,
  shut,
  onOut,
}: {
  coin?: PoolCoin
  lent: ReturnType<typeof pooled>
  /** Dollars a year for all of it, when every price is known. */
  gets?: number
  free: bigint
  shut: boolean
  onOut: (coin: string) => void
}) {
  const { network } = useSaved()
  const listed = useListed(network === 'mainnet')
  const { money } = useMoney()
  const yearly = useYearly()
  const { data: pool } = usePool(true)
  if (!c) return null
  const on = free > 0n ? free : HUNDRED
  const mine = lent.find((l) => l.id === c.id)
  const several = lent.length > 1
  const coins = several ? lent.flatMap((l) => pool?.coins.find((x) => x.id === l.id) ?? []) : [c]
  return (
    <section>
      <h2 className="sc-head">{lent.length ? t`What you lent` : t`Lend what you don’t need today`}</h2>
      {lent.length > 0 && (
        <ul>
          {lent.map((l) => (
            <li key={l.id}>
              <button type="button" className="sc-row" onClick={() => onOut(l.id)}>
                <Logo id={l.id} code={l.code} />
                <span className="sc-what">
                  <b>{l.id === XLM ? 'Stellar Lumens' : (listed.get(l.id)?.name ?? l.code)}</b>
                  <small>
                    {about(l.units, l.id)}
                    {several && ` · ${percent(pool?.coins.find((x) => x.id === l.id)?.lends ?? 0)}`}
                  </small>
                </span>
                <b>{l.usd === undefined ? '—' : money(l.usd)}</b>
              </button>
            </li>
          ))}
        </ul>
      )}
      {shut && <p className="sc-say">{`${WHY['pool-closed']}. ${FIX['pool-closed'] ?? ''}`}</p>}
      <Facts>
        <Fact name={t`You get`}>
          {t`About ${several && gets !== undefined ? money(gets) : yearly(mine?.units ?? on, c.id, c.lends)} a year`}
          <small>
            {several
              ? t`At today’s rates. They move`
              : mine
                ? t`${percent(c.lends)} today. It moves`
                : t`On ${about(on, c.id)}, at today’s rate`}
          </small>
        </Fact>
        <Fact name={t`Who has it`}>
          {t`People who borrow on Blend`}
          <small>{t`They put down more than they take`}</small>
        </Fact>
        <Fact name={t`Take it out`}>
          {coins.some((x) => (lent.find((l) => l.id === x.id)?.units ?? 0n) > x.left)
            ? t`Not all of it right now`
            : t`Any time there’s enough`}
          {coins.map((x) => (
            <small key={x.id}>{t`${about(x.left, x.id)} right now`}</small>
          ))}
        </Fact>
        <Fact name={t`What can go wrong`}>
          {t`You can lose money`}
          <small>{t`If loans aren’t paid back`}</small>
        </Fact>
      </Facts>
      {pool && pool.status > 1 && !shut && <p className="sc-say">{`${t`Nobody can borrow right now`}.`}</p>}
    </section>
  )
}

/** What borrowing takes, or how their own loan stands. */
function Loans({
  onStart,
  acts,
  cant,
}: {
  onStart: (does: Does) => void
  /** What the round buttons do already. */
  acts: Does[]
  cant: (does: Does) => boolean
}) {
  const { price } = useMoney()
  const today = useToday()
  const { data: pool } = usePool(true)
  const loans = hasLoan(pool)
  const { loan, sides, borrows, unread } = useLoan(loans)
  const c = pool?.coins.find((x) => x.id === borrows)
  if (!c) return null
  const at = sides && soldAt(loan, sides)
  if (!loans && !loan.down)
    return (
      <section>
        <h2 className="sc-head">{t`Or borrow, and keep your XLM`}</h2>
        <p className="sc-say">
          <Trans>
            Put XLM down and take {c.code} for it, without selling. If XLM falls too far, some of yours is
            sold to pay it back.
          </Trans>
        </p>
        <Facts>
          <Fact name={t`It costs`}>
            {t`${percent(c.borrows)} a year today`}
            <small>{t`It moves`}</small>
          </Fact>
        </Facts>
      </section>
    )
  const all: [Does, string][] = [
    ['put-down', t`So XLM can fall further before any is sold`],
    ['borrow', t`Costs ${percent(c.borrows)} a year today`],
    ['take-back', t`${about(loan.down, XLM)} is put down`],
  ]
  // Nothing is here twice.
  const does = all.filter(([one]) => !acts.includes(one) && (loans || one === 'take-back'))
  return (
    <section>
      <h2 className="sc-head">{loans ? t`Your loan` : t`Your XLM is still there`}</h2>
      {!loans && <p className="sc-say">{t`You owe nothing. Take it back when you like.`}</p>}
      {loans && (
        <Facts>
          <Fact name={t`You owe`}>
            {about(loan.owed, borrows)}
            <small>{t`${percent(c.borrows)} a year today. It moves`}</small>
          </Fact>
          <Fact name={t`Put down`}>{about(loan.down, XLM)}</Fact>
          <Fact name={t`XLM is sold at`}>
            {at ? price(at) : unread ? '—' : <Soon label={t`Reading the price`} />}
            {sides && <small>{today(sides.down.usd).short}</small>}
          </Fact>
        </Facts>
      )}
      <ul className="sc-list">
        {does.map(([one, note]) => (
          <li key={one}>
            <button type="button" className="sc-row" disabled={cant(one)} onClick={() => onStart(one)}>
              <span className="sc-what">
                <b>{one === 'put-down' ? t`Put down more` : one === 'borrow' ? t`Borrow more` : DO[one]}</b>
                <small>{note}</small>
              </span>
              <ChevronRight size={20} className="flex-none text-soft" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
