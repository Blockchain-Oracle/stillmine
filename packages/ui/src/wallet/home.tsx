/** Home: what they have on the field, the three things to do with it, and in the sheet what they hold and what happened. */

import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { TIME } from '@stillmine/core/config'
import { oneTimeOf } from '@stillmine/core/flow'
import { inNetwork } from '@stillmine/core/prefs'
import { activity } from '@stillmine/core/read/activity'
import type { Arrival } from '@stillmine/core/read/arrivals'
import { holdings, unpriced, worth } from '@stillmine/core/read/holdings'
import type { Home as HomeData } from '@stillmine/core/read/home'
import { ltr } from '@stillmine/core/say'
import { type ReactNode, type RefObject, useEffect, useState } from 'react'
import { Link, useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { ArrowDown, ArrowUp, type Icon, Key, Plus, ShieldTick } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { useAroundWallet, useCalled, useHome, useMoney, useSaved, useWaited, useWallet } from './bindings.tsx'
import { Title } from './frame.tsx'
import { ItemsGrid } from './items.tsx'
import { useLanding } from './landing.ts'
import { HomeNeeds, useNeeds } from './need.tsx'
import { Again, brief, CoinLine, fromWhom, Unread, Waiting, Words } from './pieces.tsx'
import { Rows } from './rows.tsx'
import { Act, Coins, Cross, Money, Scene } from './scene.tsx'
import type { Showing } from './sheets.tsx'

export function HomePage({
  seen,
  show,
  free,
  top,
  isNew,
}: {
  seen: RefObject<HomeData | undefined>
  show: (s: Showing) => void
  /** Home is all they're looking at, so a question may come up. */
  free: boolean
  /** Whose wallet this is, and the way to the others. */
  top: ReactNode
  /** Stellar said it's quantum-safe a moment ago, so the light that came on then stays on. */
  isNew: boolean
}) {
  const q = useHome()
  const { actions, prefs } = useWallet()
  const { place, network, guard } = useSaved()
  const { wallet } = useAroundWallet()
  const { money } = useMoney()
  const around = useAround()
  const [, go] = useLocation()
  const { now, news, first, none: quiet } = useLanding(q.data, seen, oneTimeOf(actions))
  const [seeing, setSeeing] = useState<'coins' | 'items'>(() =>
    window.history.state === 'items' ? 'items' : 'coins',
  )

  const every = now && holdings(now, actions)
  const isAway = (id: string) => prefs.hiddenCoins.includes(inNetwork(network, id))
  const away = every?.filter((h) => isAway(h.id)) ?? []
  const total = every && worth(every)
  const none = every ? unpriced(every) : 0
  const empty = !!now && !now.opened
  // A wallet here is on Stellar from its first second. Only the test network ever forgets one: it starts over at times.
  const wiped = empty && !!place.friendbot
  const failed = !now && (q.isError || !around.online)
  const loading = !now && !failed

  const needs = useNeeds(now, first)
  const { ask, due } = needs
  const safe = now ? now.opened && !now.oldKey && !ask?.unsure : isNew
  // Once, after the money has landed and been read: it comes before the list that says it's news. Whatever they
  // answer, it won't come up by itself again.
  const asks = due && free && quiet && !q.isFetching
  useEffect(() => {
    if (asks) void wallet.wordsAsked().then(() => go('/backup'))
  }, [asks, wallet, go])

  const all = activity(actions, now?.history?.rows ?? [], { now: around.now, guard })
  const items = [...all.now, ...all.months.flatMap((m) => m.items)]
  const isNews = (hash: string) => !!news?.hashes.includes(hash)
  // The oldest one closes as the new one opens, so the list never jumps.
  const latest = items.slice(0, 3 + items.filter((i) => i.from === 'stellar' && isNews(i.row.hash)).length)
  const reading = loading || (!!now && !now.history && q.isFetching)

  return (
    <Scene
      state={safe ? 'safe' : undefined}
      top={top}
      above={
        !now || empty
          ? ''
          : total === undefined
            ? t`No price right now`
            : none
              ? plural(none, { one: '# coin has no price', other: '# coins have no price' })
              : ''
      }
      held={
        every ? (
          <Cross of={total === undefined ? 'coins' : money(total)}>
            {total === undefined ? (
              <Coins amount={brief(every.find((h) => h.id === 'native')?.amount ?? '0')} code="XLM" />
            ) : (
              <Money usd={total} />
            )}
          </Cross>
        ) : failed ? (
          <p className="sc-money">—</p>
        ) : (
          <span className="ghost sc-waits" role="status" aria-label={t`Loading your balance`} />
        )
      }
      chip={<State {...{ news, loading }} home={now} unsure={ask?.unsure} />}
      acts={
        !wiped && (
          <>
            <Act
              Icon={ArrowUp}
              main={!empty}
              disabled={!now || empty || !around.online || ask?.cut}
              onPress={() => go('/send')}
            >
              {t`Pay`}
            </Act>
            <Act Icon={ArrowDown} main={empty} onPress={() => go('/receive')}>
              {t`Get paid`}
            </Act>
            {place.friendbot && (
              <Act Icon={Plus} onPress={() => go('/add')}>
                {t({ message: 'Add money', context: 'One or two short words, under a round button' })}
              </Act>
            )}
          </>
        )
      }
    >
      <Title className="sr-only">{t`Home`}</Title>
      {wiped ? (
        <>
          <h2 className="sc-title">{t`The test network started over`}</h2>
          <p className="sc-say">{t`It does at times, and forgets everyone. Real money never does this.`}</p>
          <div className="sc-foot">
            <Button onClick={() => wallet.add(network)}>{t`Make a new wallet`}</Button>
          </div>
        </>
      ) : failed ? (
        <Unread online={around.online} busy={q.isFetching} onAgain={() => q.refetch()} />
      ) : (
        <>
          <HomeNeeds {...{ needs, show, first }} home={now} />
          <div className="sc-lists">
            <section aria-label={seeing === 'items' ? t`Your collectibles` : t`Your coins`}>
              <Words
                name={t`What you have`}
                all={[
                  ['coins', t`Coins`],
                  ['items', t`Collectibles`],
                ]}
                now={seeing}
                onPick={setSeeing}
              />
              {seeing === 'items' && now?.opened ? (
                <ItemsGrid />
              ) : empty ? (
                <p className="sc-say">{t`No money here yet. It shows the moment it lands.`}</p>
              ) : every ? (
                <ul>
                  {every
                    .filter((h) => !isAway(h.id))
                    .map((h) => (
                      <li key={h.id} data-coin={h.id}>
                        <button type="button" className="sc-row" onClick={() => go(`/coin/${h.id}`)}>
                          <CoinLine of={h} />
                        </button>
                      </li>
                    ))}
                  {!now?.oldKey && !ask?.cut && (
                    <li>
                      <Link href="/protection/coin" className="sc-row">
                        <span className="sc-mark">
                          <Plus size={20} />
                        </span>
                        <span className="sc-what">
                          <b>{t`Add a coin`}</b>
                        </span>
                      </Link>
                    </li>
                  )}
                  {away.length > 0 && (
                    <li>
                      {/* The total above still counts them. */}
                      <Link href="/settings/hidden" className="wl-extra">
                        <Trans>{away.length} hidden</Trans>
                        <span>
                          {!!worth(away) && `· ${money(worth(away) ?? 0)} `}· <u>{t`Show`}</u>
                        </span>
                      </Link>
                    </li>
                  )}
                </ul>
              ) : (
                <Waiting label={t`Loading your coins`} of={[124, 56, 88]} />
              )}
            </section>
            {!empty && (reading || !!latest.length || !now?.history) && (
              <section aria-label={t`Latest`}>
                <header className="sc-heads">
                  <h2>{t`Latest`}</h2>
                  <Link href="/activity">{t`See all`}</Link>
                </header>
                {reading ? (
                  <Waiting label={t`Loading your activity`} of={[132, 120, 126]} />
                ) : (
                  <Rows
                    items={latest}
                    show={show}
                    keyOf={(i) => (i.from === 'here' ? i.id : `${i.row.hash}${i.row.kind}${i.row.coin?.id}`)}
                    look={(i, n) =>
                      i.from === 'stellar' && isNews(i.row.hash) ? 'wl-fresh' : n > 2 ? 'wl-leaving' : ''
                    }
                  />
                )}
                {!reading && !now?.history && (
                  <Again onClick={() => void q.refetch()}>{t`Couldn’t load this.`}</Again>
                )}
              </section>
            )}
          </div>
        </>
      )}
    </Scene>
  )
}

/** One line under the number: money that just came, or how the wallet stands. Its room is there before its words are. */
function State({
  news,
  home,
  unsure,
  loading,
}: {
  news?: Arrival
  home?: HomeData
  unsure?: string
  loading: boolean
}) {
  const called = useCalled()
  // A fresh answer usually takes less than this. Said any sooner, the line would only flicker.
  const slow = useWaited(TIME.slow) && loading
  const [Mark, words]: [Icon | undefined, string] = news
    ? [ArrowDown, t`${ltr(`+${brief(news.amount)} ${news.code}`)} from ${fromWhom(news, called)}`]
    : slow
      ? [undefined, t`Still trying to reach Stellar`]
      : !home?.opened
        ? [undefined, '']
        : home.oldKey
          ? [Key, t`Not quantum-safe yet`]
          : unsure
            ? [undefined, unsure]
            : [ShieldTick, t`Quantum-safe`]
  const inside = (
    <>
      {Mark && <Mark size={18} />}
      {words && <span>{words}</span>}
    </>
  )
  return (
    <div role="status">
      <Cross of={words}>
        {home?.opened && !news ? (
          <Link href="/protection" className="sc-chip">
            {inside}
          </Link>
        ) : (
          <span className="sc-chip">{inside}</span>
        )}
      </Cross>
    </div>
  )
}
