/** Looking at an address that its owner's own wallet still opens. It's Home, on plain paper, with one thing to press. */
import { t } from '@lingui/core/macro'
import type { Span } from '@stillmine/core/read/price'
import type { Row } from '@stillmine/core/read/rows'
import { ltr } from '@stillmine/core/say'
import type { Looking } from '@stillmine/core/wallet'
import { short } from '@stillmine/core/words'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { Button } from '../../parts.tsx'
import { Spans } from '../beside.tsx'
import { useAroundWallet, useHide, useMoney, WithPictures } from '../bindings.tsx'
import { TheirLogo } from '../connect.tsx'
import { Title, useReadTo } from '../frame.tsx'
import { Big, useTold, xlmIn } from '../home.tsx'
import { BalanceLine, type Touch } from '../line.tsx'
import { SAID, spansOf, useOverTime } from '../over-time.ts'
import { brief, CoinLine, itemName, Unread, Waiting, Words } from '../pieces.tsx'
import { TextButton } from '../pieces-more.tsx'
import { markOf, named, when } from '../rows.tsx'
import { useTheirs } from '../theirs-money.tsx'
import { Figure } from './figure.tsx'
import { Switch } from './switch.tsx'

/** What happened last. The rest is there once it's theirs here. */
const LAST = 12

export function LookPage({ at }: { at: Looking }) {
  const { wallet } = useAroundWallet()
  const [path, go] = useLocation()
  if (path === '/switch')
    return <Switch owner={at.owner} by={at.by} words={false} others={[]} onBack={() => go('/')} />
  return (
    <WithPictures>
      <Looks at={at} onSwitch={() => go('/switch')} onLeave={() => void wallet.disconnect()} />
    </WithPictures>
  )
}

function Looks({ at, onSwitch, onLeave }: { at: Looking; onSwitch: () => void; onLeave: () => void }) {
  const page = useReadTo()
  const cache = useQueryClient()
  const { online } = useAround()
  const { money } = useMoney()
  const hide = useHide()
  const { data, list, total, failed, busy, again } = useTheirs(at)
  const [span, setSpan] = useState<Span>('1D')
  const [touch, setTouch] = useState<Touch>()
  const [seeing, setSeeing] = useState<'coins' | 'activity'>('coins')
  const past = useOverTime({ home: data, every: list, span })
  const line = total === undefined ? undefined : past.shown?.line
  const says = useTold(touch, line, past.shown?.span ?? span)
  const coins = list?.filter((h) => h.id === 'native' || Number(h.amount) > 0)
  const rows = data?.history?.rows.slice(0, LAST)
  const names = data?.history?.names
  const called = (a: string) => names?.[a]?.name ?? short(a)

  return (
    <main ref={page} className="sc hm sc-plain lk">
      <div className="sc-field">
        <header className="sc-top">
          <span className="lk-whose">
            <TheirLogo of={at.by} />
            <span>
              <b>{at.by.name}</b>
              <small dir="ltr">{short(at.owner)}</small>
            </span>
          </span>
          <TextButton
            onClick={() => {
              onLeave()
              // What this address held isn't kept on the device either.
              cache.removeQueries({ queryKey: [at.network, at.owner] })
            }}
          >
            {t`Disconnect`}
          </TextButton>
        </header>
        <div className="hm-top">
          <Title className="sr-only">{t`Your address`}</Title>
          <div className="hm-has">
            <Big
              usd={touch?.value ?? total}
              {...{ failed: !!failed, loading: !list && !failed }}
              still={!!touch}
              xlm={xlmIn(list)}
            />
          </div>
          <p className="hm-gain">{says}</p>
        </div>
        <div className="hm-over">
          <BalanceLine
            {...{ line, marks: line ? past.marks : [], of: at.owner, onTouch: setTouch }}
            says={`${hide(money(touch?.value ?? total ?? 0))}. ${touch ? '' : SAID[span]}`}
          />
        </div>
        <Spans spans={spansOf(past.moves)} span={span} onPick={(s) => [setSpan(s), setTouch(undefined)]} />
      </div>
      <div className="hm-body">
        <section className="lk-offer">
          <Figure of={at.owner} />
          <div>
            <h2>{t`This address isn’t quantum-safe yet`}</h2>
            <p>
              {online
                ? t`You’re only looking. Nothing has changed, and ${at.by.name} works as before.`
                : t`You’re offline. This is what we last saw.`}
            </p>
            <Button onClick={onSwitch}>{t`Make it quantum-safe`}</Button>
          </div>
        </section>
        {failed ? (
          <Unread online={online} busy={busy} onAgain={again} />
        ) : (
          <section aria-label={seeing === 'coins' ? t`Coins` : t`Activity`}>
            <Words
              name={t`What you have`}
              all={[
                ['coins', t`Coins`],
                ['activity', t`Activity`],
              ]}
              now={seeing}
              onPick={setSeeing}
            />
            {!coins ? (
              <Waiting label={t`Loading your coins`} of={[124, 56, 88]} />
            ) : seeing === 'coins' ? (
              <ul>
                {coins
                  .sort((a, b) => (b.usd ?? -1) - (a.usd ?? -1))
                  .map((h) => (
                    <li key={h.id} className="sc-row">
                      <CoinLine of={h} day />
                    </li>
                  ))}
              </ul>
            ) : (
              <ul>
                {rows?.map((r) => (
                  <li key={r.id} className="sc-row">
                    <span className="sc-mark">{markOf(r, 20)}</span>
                    <span className="sc-what">
                      <b>{titleOf(r, called)}</b>
                      <small>{when(r.at)}</small>
                    </span>
                    <b data-tone={r.kind === 'received' ? 'in' : r.kind === 'sent' ? 'out' : undefined}>
                      {sumOf(r)}
                    </b>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </main>
  )
}

const titleOf = (r: Row, called: (address: string) => string) =>
  r.who && r.kind === 'received'
    ? t`From ${called(r.who)}`
    : r.who && r.kind === 'sent'
      ? t`To ${called(r.who)}`
      : named(r)
const sumOf = (r: Row) => {
  if (r.item) return itemName(r.item)
  if (!r.amount || !r.coin) return undefined
  const sign = r.kind === 'received' ? '+' : r.kind === 'sent' ? '−' : ''
  return ltr(`${sign}${brief(r.amount)} ${r.coin.code}`)
}
