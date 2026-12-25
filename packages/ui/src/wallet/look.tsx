/** Looking at an address that's still opened by its owner's own wallet: their money, and that nothing has changed. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { holdings } from '@stillmine/core/read/holdings'
import type { Row } from '@stillmine/core/read/rows'
import { ltr } from '@stillmine/core/say'
import type { Looking } from '@stillmine/core/wallet'
import { short } from '@stillmine/core/words'
import { useQueryClient } from '@tanstack/react-query'
import { useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { type Called, useAroundWallet, useMoney, WithPictures } from './bindings.tsx'
import { Changes } from './bring.tsx'
import { Title } from './frame.tsx'
import { brief, itemName, Logo, TextButton } from './pieces.tsx'
import { markOf, named, when } from './rows.tsx'
import { Scene } from './scene.tsx'
import { MoneyAt, useTheirs } from './theirs-money.tsx'

export function LookPage({ at }: { at: Looking }) {
  const { wallet } = useAroundWallet()
  const [path, go] = useLocation()
  const { online } = useAround()
  const cache = useQueryClient()
  const { money } = useMoney()
  const { data } = useTheirs(at)
  const coins = data && holdings(data, []).filter((h) => h.id === 'native' || Number(h.amount) > 0)
  const rows = data?.history?.rows.slice(0, 3)
  const names = data?.history?.names
  const called: Called = (a) => names?.[a]?.name ?? short(a)

  if (path === '/switch')
    return <Changes owner={at.owner} by={at.by} words={false} others={[]} onBack={() => go('/')} />
  return (
    <WithPictures>
      <Scene state="not-yet" above={short(at.owner)} held={<MoneyAt {...at} />}>
        <Title className="sr-only">{t`Your address`}</Title>
        <button
          type="button"
          role="switch"
          aria-checked="true"
          className="sc-row sc-need"
          onClick={() => go('/switch')}
        >
          <span className="sc-what">
            <b>{t`Your old key is on`}</b>
            <small>{t`Turn it off to be quantum-safe`}</small>
          </span>
          <span className="sc-toggle" aria-hidden="true" />
        </button>
        <p className="sc-say sc-only">
          {online
            ? t`You’re only looking. Nothing has changed, and ${at.by.name} works as before.`
            : t`You’re offline. This is what we last saw.`}
        </p>
        <h2 className="sc-head">{t`Coins`}</h2>
        <ul className="sc-list" aria-busy={!coins}>
          {coins
            ? coins.map((h) => (
                <li key={h.id} className="sc-row">
                  <Logo id={h.id} code={h.code} />
                  <span className="sc-what">
                    <b>{h.name}</b>
                    <small>{ltr(`${brief(h.amount)} ${h.code}`)}</small>
                  </span>
                  <b>{h.usd === undefined ? '—' : money(h.usd)}</b>
                </li>
              ))
            : [0, 1].map((n) => (
                <li key={n} className="sc-row">
                  <span className="ghost sc-logo" />
                  <span className="ghost" style={{ width: 90 + n * 30, height: 16 }} />
                </li>
              ))}
        </ul>
        {!!rows?.length && (
          <>
            <h2 className="sc-head">{t`Latest`}</h2>
            <ul className="sc-list">
              {rows.map((r) => (
                <li key={r.id} className="sc-row">
                  <span className="sc-mark">{markOf(r, 20)}</span>
                  <span className="sc-what">
                    <b>{titleOf(r, called)}</b>
                    <small>{when(r.at)}</small>
                  </span>
                  <b>{sumOf(r)}</b>
                </li>
              ))}
            </ul>
          </>
        )}
        <TextButton
          onClick={() => {
            void wallet.disconnect()
            // What this address held isn't kept on the device either.
            cache.removeQueries({ queryKey: [at.network, at.owner] })
          }}
        >
          {t`Disconnect ${at.by.name}`}
        </TextButton>
      </Scene>
    </WithPictures>
  )
}

const titleOf = (r: Row, called: Called) =>
  r.who && r.kind === 'received' ? (
    <Trans>From {called(r.who)}</Trans>
  ) : r.who && r.kind === 'sent' ? (
    <Trans>To {called(r.who)}</Trans>
  ) : (
    named(r)
  )
const sumOf = (r: Row) => {
  if (r.item) return itemName(r.item)
  if (!r.amount || !r.coin) return undefined
  const sign = r.kind === 'received' ? '+' : r.kind === 'sent' ? '−' : ''
  return ltr(`${sign}${brief(r.amount)} ${r.coin.code}`)
}
