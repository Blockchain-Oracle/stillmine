/** Being able to receive one more coin. Anyone can give a coin any name, so who made it is always shown. */

import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { FIRST_COINS, MOST_COINS, NETWORKS, RESERVE } from '@stillmine/core/config'
import { type Asset, findCoins, readCoin } from '@stillmine/core/read/assets'
import { locale, ltr } from '@stillmine/core/say'
import { short } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { useDeferredValue } from 'react'
import { useLocation } from 'wouter'
import { useHistoryState } from 'wouter/use-browser-location'
import { useAround } from '../../data.tsx'
import { FaceId } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useHome, useListed, useMaker, usePaused, useSaved } from '../bindings.tsx'
import { Title, useBack, useKept, useOpen, useWhileHere } from '../frame.tsx'
import { usePasskey } from '../outside.tsx'
import { exact, Fact, Facts, Logo, offline, TextButton, Waiting, Wrong } from '../pieces.tsx'
import { writeSwap } from '../swap/draft.ts'
import { Own } from './own.tsx'

const SHOWN = 6
/** From the public lists, before anything is typed. */
const FIRST = 8
const count = (n: number) =>
  new Intl.NumberFormat(locale(), { notation: 'compact', maximumFractionDigits: 1 }).format(n)
const held = (n: number) => plural(n, { one: `${count(n)} holder`, other: `${count(n)} holders` })

export function CoinPage() {
  const { id: wallet, network } = useSaved()
  const listed = useListed()
  const maker = useMaker()
  const { data: home } = useHome()
  const { online } = useAround()
  const open = useOpen()
  const [, go] = useLocation()
  const back = useBack()
  const [typed, setTyped] = useKept('typed', '')
  /**
   * The one they picked has a place of its own in the history, so Back finds the list again. `meant`: another page needs
   * exactly this one, so it's asked about and never searched for.
   */
  const { picked, swaps, meant } =
    useHistoryState<{ picked?: Asset; swaps?: boolean; meant?: string } | null>() ?? {}
  const text = useDeferredValue(usePaused(typed.trim(), 350))
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: ['coins', network, text],
    queryFn: ({ signal }) => findCoins(NETWORKS[network], text, signal),
    enabled: !!readCoin(text),
    meta: { passing: true },
    staleTime: 5 * 60_000,
  })
  /** Said from the first letter: they've stopped typing in a moment, and then Stellar is asked. */
  const looking = isFetching || (!!typed.trim() && typed.trim() !== text)
  const mine = new Set(home?.coins.map((c) => c.id))
  /** For a swap they're writing. It has to be able to arrive first. */
  const pick = (a: Asset) => {
    if (swaps) writeSwap(wallet, { into: a.id, giveAt: undefined, intoAt: undefined })
    if (!mine.has(a.id)) open('/protection/coin', { picked: a, typed, swaps })
    else if (swaps) go('/swap')
    else open(`/coin/${a.id}`)
  }
  const full = (home?.coins.length ?? 0) >= MOST_COINS
  if (full)
    return (
      <Own step="full" onBack={back}>
        <Title className="sc-title">{t`No room for another coin`}</Title>
        <p className="sc-say">
          <Trans>This wallet holds {MOST_COINS} at most.</Trans>
        </p>
        <div className="sc-foot">
          <Button onClick={back}>{t`Go back`}</Button>
        </div>
      </Own>
    )
  const one = picked ?? data?.find((a) => a.id === meant)
  if (one && !mine.has(one.id)) return <AddCoin coin={one} back={() => window.history.back()} />
  if (meant === text && !data && !isError && online)
    return (
      <Own step="opening" onBack={back}>
        <Waiting label={t`Looking for coins`} of={[96, 72]} />
      </Own>
    )

  // The ones on the lists come first: a copy can have the same name, but not the same maker.
  const list = data
    ?.filter((a) => a.holders > 0 || a.id === typed.trim())
    .sort((a, b) => Number(listed.has(b.id)) - Number(listed.has(a.id)))
    .slice(0, SHOWN)
  const known =
    network === 'mainnet'
      ? [...listed.values()].map((c) => c.id)
      : FIRST_COINS[network].filter((c) => c !== 'native')
  const first = typed.trim() ? [] : known.filter((id) => !mine.has(id)).slice(0, FIRST)
  return (
    <Own step="coin" onBack={back}>
      <Title className="sc-title">{t`Add a coin`}</Title>
      <label className="wl-field">
        <span className="sr-only">
          <Trans>The coin’s name</Trans>
        </span>
        <input
          // biome-ignore lint/a11y/noAutofocus: this page asks one thing
          autoFocus
          className="w-full outline-none placeholder:text-soft"
          placeholder={t`Name, like AQUA`}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          spellCheck={false}
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          enterKeyHint="search"
        />
      </label>
      {!list && looking && online ? (
        <Waiting label={t`Looking for coins`} of={[96, 72]} />
      ) : (
        <ul className="sc-list" aria-busy={looking}>
          {first.map((id) => {
            const [code = '', issuer = ''] = id.split(':')
            const { name } = listed.get(id) ?? {}
            return (
              <li key={id}>
                {/* Picking one searches for exactly it, so its facts are read fresh from Stellar. */}
                <button type="button" className="sc-row" onClick={() => setTyped(id)}>
                  <Logo id={id} code={code} />
                  <span className="sc-what">
                    <b>{name ?? code}</b>
                    <small>
                      {name && `${code} · `}
                      {maker({ id, issuer })}
                    </small>
                  </span>
                </button>
              </li>
            )
          })}
          {list?.map((a) => (
            <li key={a.id}>
              <button type="button" className="sc-row" onClick={() => pick(a)}>
                <Logo id={a.id} code={a.code} />
                <span className="sc-what">
                  <b>{a.code}</b>
                  <small>
                    {mine.has(a.id) ? t`You have it` : held(a.holders)}
                    {' · '}
                    {maker(a)}
                  </small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="sc-under" role="status">
        {!online ? (
          <Wrong>{offline()}</Wrong>
        ) : isError ? (
          <Wrong>{t`Couldn’t reach Stellar.`}</Wrong>
        ) : (
          // What isn’t a name at all gets the same help as a name nobody uses.
          ((list && !list.length && !isFetching) || (text && !looking && !readCoin(text))) && (
            <p>
              {list && `${t`Nobody holds a coin with that name.`} `}
              <Trans>Check the spelling, or paste its maker’s address after it.</Trans>
            </p>
          )
        )}
      </div>
      {isError && online && (
        <div className="sc-foot">
          <Button busy={isFetching} onClick={() => void refetch()}>
            {t`Try again`}
          </Button>
        </div>
      )}
    </Own>
  )
}

function AddCoin({ coin: a, back }: { coin: Asset; back: () => void }) {
  const { wallet, server } = useAroundWallet()
  const { network } = useSaved()
  const { online } = useAround()
  const { busy, problem, ask } = usePasskey()
  const here = useWhileHere()
  const maker = useMaker()
  // The lists are about real money, so they say nothing on the test network.
  const {
    data: who,
    isLoading: checking,
    isError: unchecked,
  } = useQuery({
    queryKey: ['known', a.issuer],
    queryFn: async () => (await server.known(a.issuer)) ?? null,
    enabled: network === 'mainnet',
    // Adding waits for this, so it asks once more at most.
    ...{ refetchInterval: false, retry: 1, retryDelay: 300, meta: { passing: true } },
  })
  const fraud = who?.stop === 'fraud'
  const add = () => ask('change', () => wallet.change({ kind: 'coin', coin: a.id }, here()))
  return (
    <Own step="ask" onBack={back}>
      <header className="sc-costs">
        <Logo id={a.id} code={a.code} />
        <Title className="sc-title">{t`Add ${a.code}?`}</Title>
      </header>
      {fraud ? (
        <div className="sc-under">
          <Wrong>{t`People have reported whoever made this coin for fraud.`}</Wrong>
        </div>
      ) : (
        <p className="sc-say" role="status">
          {checking
            ? t`Checking who made it`
            : unchecked
              ? t`Couldn’t check if its maker was reported. Names can be copied.`
              : t`Names can be copied.`}
        </p>
      )}
      <Facts>
        <Fact name={t`Made by`} whole={a.issuer}>
          {/* Shortened, it would only say the same thing twice. */}
          {maker(a) === short(a.issuer) ? null : maker(a)}
        </Fact>
        <Fact name={t`Set aside`}>{t`${ltr(`${exact(RESERVE.each)} XLM`)}, still yours`}</Fact>
        {a.freezes && <Fact name={t`Its maker can`}>{t`Freeze it or take it back`}</Fact>}
        {a.asks && <Fact name={t`Before you get any`}>{t`Its maker has to say yes`}</Fact>}
      </Facts>
      <div className="sc-foot">
        <Wrong>{online ? problem : offline()}</Wrong>
        {fraud ? (
          <>
            <Button onClick={back}>{t`Go back`}</Button>
            <TextButton busy={!!busy} disabled={!online} onClick={add}>
              {t`Add it anyway`}
            </TextButton>
          </>
        ) : (
          <Button busy={!!busy || (checking && online)} disabled={!online || checking} onClick={add}>
            <Trans>Add {a.code}</Trans> {!busy && !checking && <FaceId size={20} />}
          </Button>
        )}
      </div>
    </Own>
  )
}
