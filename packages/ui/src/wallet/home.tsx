/** Home: what they have on the field, the three things to do with it, and in the sheet what they hold and what happened. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { inNetwork } from '@stillmine/core/prefs'
import { activity } from '@stillmine/core/read/activity'
import { worth } from '@stillmine/core/read/holdings'
import type { Home as HomeData } from '@stillmine/core/read/home'
import { type ReactNode, type RefObject, useEffect } from 'react'
import { Link, useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { ArrowDown, ArrowUp, Plus } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { State, useBalance } from './balance.tsx'
import { ownOf, useAroundWallet, useHome, useMoney, useSaved, useWallet } from './bindings.tsx'
import { aboutMoney } from './draft.ts'
import { Title, useKept, useOpen } from './frame.tsx'
import { ItemsGrid } from './items.tsx'
import { useLanding } from './landing.ts'
import { HomeNeeds, useNeeds } from './need.tsx'
import { Again, CoinLine, PoolLine, Unread, Waiting, Words } from './pieces.tsx'
import { Rows } from './rows.tsx'
import { Act, Scene } from './scene.tsx'

export function HomePage({
  seen,
  free,
  top,
  isNew,
}: {
  seen: RefObject<HomeData | undefined>
  /** Home is all they're looking at, so a question may come up. */
  free: boolean
  /** Whose wallet this is, and the way to the others. */
  top: ReactNode
  /** Stellar said it's quantum-safe a moment ago, so the light that came on then stays on. */
  isNew: boolean
}) {
  const q = useHome()
  const { actions, prefs } = useWallet()
  const { id, place, network, guard } = useSaved()
  const { wallet } = useAroundWallet()
  const { money } = useMoney()
  const around = useAround()
  const [, go] = useLocation()
  const open = useOpen()
  const { now, news, first, none: quiet } = useLanding(q.data, seen, ownOf(actions, guard))
  const [seeing, setSeeing] = useKept<'coins' | 'items'>('seeing', 'coins')

  const isAway = (id: string) => prefs.hiddenCoins.includes(inNetwork(network, id))
  const empty = !!now && !now.opened
  // A wallet here is on Stellar from its first second. Only the test network ever forgets one: it starts over at times.
  const wiped = empty && !!place.friendbot
  const failed = !now && (q.isError || !around.online)
  const loading = !now && !failed
  const { every, there, above, held } = useBalance(now, failed)
  const away = every?.filter((h) => isAway(h.id)) ?? []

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
      {...{ top, above, held }}
      chip={<State {...{ news, loading }} home={now} unsure={ask?.unsure} />}
      acts={
        !wiped && (
          <>
            <Act
              Icon={ArrowUp}
              main={!empty}
              disabled={!now || empty || !around.online || ask?.cut}
              onPress={() => [aboutMoney(id), go('/send')]}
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
          <HomeNeeds {...{ needs, first }} home={now} />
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
                        <button type="button" className="sc-row" onClick={() => open(`/coin/${h.id}`)}>
                          <CoinLine of={h} />
                        </button>
                      </li>
                    ))}
                  {there.map((p) => (
                    <li key={p.as + p.id}>
                      <button type="button" className="sc-row" onClick={() => go('/earn')}>
                        <PoolLine of={p} />
                      </button>
                    </li>
                  ))}
                  {!now?.oldKey && !ask?.cut && (
                    <li>
                      <button type="button" className="sc-row" onClick={() => open('/protection/coin')}>
                        <span className="sc-mark">
                          <Plus size={20} />
                        </span>
                        <span className="sc-what">
                          <b>{t`Add a coin`}</b>
                        </span>
                      </button>
                    </li>
                  )}
                  {away.length > 0 && (
                    <li>
                      {/* The total above still counts them. */}
                      <button type="button" className="wl-extra" onClick={() => open('/settings/hidden')}>
                        <Trans>{away.length} hidden</Trans>
                        <span>
                          {!!worth(away) && `· ${money(worth(away) ?? 0)} `}· <u>{t`Show`}</u>
                        </span>
                      </button>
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
