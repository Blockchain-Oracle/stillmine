/** How much, and from which coin. The number is on the field, and the keys for it are in the sheet. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { keepsFor } from '@stillmine/core/flow'
import { fromUnits } from '@stillmine/core/money'
import { isPayable } from '@stillmine/core/people'
import type { Held } from '@stillmine/core/read/holdings'
import { ltr } from '@stillmine/core/say'
import { sendProblem } from '@stillmine/core/words'
import { type FormEvent, useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { AlertCircle, ChevronDown } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useSaved } from '../bindings.tsx'
import { useDraft, writeDraft } from '../draft.ts'
import { Title, useFor } from '../frame.tsx'
import { CoinLine, exact, Logo, Waiting } from '../pieces.tsx'
import { useStands } from '../protection/own.tsx'
import { Coins, Scene } from '../scene.tsx'
import { ABOUT_WHO, useAnswered, usePayee, useWorth, useWritten } from './payee.ts'
import { Keys, TypedCoins, useAmount, useKeys } from './typed.tsx'

export function AmountPage() {
  const { wallet } = useAroundWallet()
  const { id } = useSaved()
  const { online } = useAround()
  const d = useDraft(id)
  const { to, amount } = d
  const [, go] = useLocation()
  const state = useStands()
  const who = usePayee(d)
  const worth = useWorth()
  const keys = useKeys()
  const typed = useAmount(amount, (text) => writeDraft(id, { amount: text }))
  const { receiver, list, coin, code, lacks, units, memo, problem, what } = useWritten(d)
  useAnswered(d)
  const borrows = coin ? keepsFor({ kind: 'send', coin, amount: '0', to, ...(memo && { memo }) }) : 0n
  const says = problem && coin ? sendProblem(problem, coin.code, borrows) : undefined
  /** The check found that this coin can't go there, and sent them here for another one. */
  const [choosing, setChoosing] = useState(useFor('coins'))

  // The dry run starts while they're still looking at the number, so the next page opens ready.
  const key = online && what && [what.coin.id, what.amount, what.to, what.memo?.kind, what.memo?.value].join()
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` says everything about `what`
  useEffect(() => {
    if (!key || !what) return
    const soon = setTimeout(() => void wallet.prepare(what).catch(() => undefined), 400)
    return () => clearTimeout(soon)
  }, [key])
  // Opened without anyone chosen, such as from an old link.
  useEffect(() => {
    if (!isPayable(to)) go('/send', { replace: true })
  }, [to, go])

  /** One press puts it right. */
  const fix =
    problem === 'two-memos' || problem === 'no-memo-there'
      ? { memo: '', kind: undefined, fixed: undefined }
      : problem === 'must-open-first'
        ? { coin: 'native', amount: '' }
        : undefined
  /** The answer isn't on this page. */
  const elsewhere =
    says?.field === 'memo'
      ? '/send/memo'
      : problem === 'needs-xlm' && coin?.id !== 'native'
        ? '/receive'
        : problem && ABOUT_WHO.includes(problem)
          ? '/send'
          : undefined
  const next = (e: FormEvent) => {
    e.preventDefault()
    if (what && online) go('/send/check')
  }
  const above = t`To ${who}`
  const spendable = list.filter((h) => h.free > 0n)
  const inMoney =
    units && coin
      ? worth({ kind: 'send', to, amount: `${units}`, coin: { id: coin.id, code: coin.code } })
      : ''

  const wrong = lacks
    ? lacks.twin
      ? t`Yours is another maker’s ${code}.`
      : t`You don’t have ${code}.`
    : online && !says && receiver.isError && isPayable(to)
      ? t`Couldn’t check this address.`
      : says?.text
  const chip = wrong ? (
    <span className="sc-chip sc-wrong" role="alert">
      <AlertCircle size={18} />
      <span>{wrong}</span>
    </span>
  ) : undefined

  // The coin this was for isn't theirs, so the others are what's left to choose from.
  if (choosing || (lacks && spendable.length))
    return (
      <Scene
        {...{ state, above }}
        step="coins"
        held={<Coins amount={typed.shown || '0'} code={code} />}
        chip={lacks && chip}
        says={inMoney}
        onBack={() => (lacks ? go('/send') : setChoosing(false))}
      >
        <Title className="sc-title">{t`Which coin?`}</Title>
        <ul className="sc-list">
          {spendable.map((h) => (
            <li key={h.id}>
              <button
                type="button"
                className="sc-row"
                aria-current={h.id === coin?.id || undefined}
                onClick={() => {
                  if (h.id !== coin?.id) writeDraft(id, { coin: h.id, amount: '' })
                  setChoosing(false)
                }}
              >
                <CoinLine of={h} />
              </button>
            </li>
          ))}
        </ul>
      </Scene>
    )

  return (
    <Scene
      {...{ state, above }}
      step="amount"
      held={<TypedCoins of={typed} keys={keys} code={code} wrong={says?.field === 'amount'} />}
      chip={chip}
      says={inMoney}
      onBack={() => go('/send')}
    >
      <form onSubmit={next} className="contents">
        <Title className="sr-only">{t`How much?`}</Title>
        {coin ? (
          <From
            coin={coin}
            onPick={spendable.length > 1 ? () => setChoosing(true) : undefined}
            onMax={() => {
              // What the one-time address borrows has to be there too.
              const most = coin.id === 'native' ? coin.free - borrows : coin.free
              const all = fromUnits(most > 0n ? most : 0n)
              typed.take({ value: all, at: all.length })
            }}
          />
        ) : (
          !lacks && <Waiting label={t`Loading your coins`} of={[124]} />
        )}
        <div className="sc-foot">
          {keys && !lacks && <Keys of={typed} />}
          {lacks ? (
            <Button onClick={() => go('/receive')}>{t`Add money`}</Button>
          ) : receiver.isError && !says && online ? (
            <Button busy={receiver.isFetching} onClick={() => receiver.refetch()}>
              {t`Try again`}
            </Button>
          ) : fix && online ? (
            <Button onClick={() => writeDraft(id, fix)}>{says?.button}</Button>
          ) : elsewhere && online ? (
            <Button onClick={() => go(elsewhere)}>{says?.button}</Button>
          ) : (
            <Button
              type="submit"
              busy={!says && online && !receiver.data && !!coin}
              disabled={!what || !online}
            >
              {!online ? t`You’re offline` : (says?.button ?? t`Continue`)}
            </Button>
          )}
        </div>
      </form>
    </Scene>
  )
}

/** The coin it comes from. It can only be pressed when there's another to pick. */
function From({ coin: h, onPick, onMax }: { coin: Held; onPick?: () => void; onMax: () => void }) {
  const inside = (
    <>
      <Logo id={h.id} code={h.code} />
      <span className="sc-what">
        <b>
          <span>{h.name}</span>
          {onPick && <ChevronDown size={18} />}
        </b>
        <small>{t`${ltr(`${exact(h.free)} ${h.code}`)} to spend`}</small>
      </span>
    </>
  )
  return (
    <div className="sc-from">
      {onPick ? (
        <button type="button" className="sc-row" onClick={onPick} aria-label={t`${h.name}. Change coin`}>
          {inside}
        </button>
      ) : (
        <span className="sc-row">{inside}</span>
      )}
      <button type="button" className="wl-pill" onClick={onMax} disabled={h.free === 0n}>
        <Trans>Max</Trans>
      </button>
    </div>
  )
}
