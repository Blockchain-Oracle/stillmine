/** Being able to receive one more coin. Anyone can give a coin any name, so who made it is always shown. */

import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { FIRST_COINS, MOST_COINS, NETWORKS, RESERVE, USDC } from '@stillmine/core/config'
import { type Asset, findCoins, readCoin } from '@stillmine/core/read/assets'
import { locale, ltr } from '@stillmine/core/say'
import { short } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { useDeferredValue, useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { ChevronRight, FaceId } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useHome, useListed, useSaved } from '../bindings.tsx'
import { Page } from '../frame.tsx'
import { usePasskey } from '../outside.tsx'
import { exact, Fact, Facts, Ghost, Logo, Net, offline, TextButton, Wrong } from '../pieces.tsx'
import { Rest } from '../rest.tsx'

const SHOWN = 6
/** From the public lists, before anything is typed. */
const FIRST = 8
const PAUSE = 350
const count = (n: number) =>
  new Intl.NumberFormat(locale(), { notation: 'compact', maximumFractionDigits: 1 }).format(n)
const held = (n: number) => plural(n, { one: `${count(n)} holder`, other: `${count(n)} holders` })

/** What was typed, once they've stopped typing. */
function usePaused(text: string) {
  const [still, setStill] = useState(text)
  useEffect(() => {
    const id = setTimeout(() => setStill(text), PAUSE)
    return () => clearTimeout(id)
  }, [text])
  return useDeferredValue(still)
}

/** A name under a coin: who the public lists say made it, or the start and end of their address. */
function useMaker() {
  const { network } = useSaved()
  const listed = useListed()
  return (a: { id: string; issuer: string }) =>
    a.id === USDC[network] ? 'Circle' : (listed.get(a.id)?.by ?? short(a.issuer))
}

export function CoinPage() {
  const { network } = useSaved()
  const listed = useListed()
  const maker = useMaker()
  const { data: home } = useHome()
  const { online } = useAround()
  const [, go] = useLocation()
  const [typed, setTyped] = useState('')
  const [picked, setPicked] = useState<Asset>()
  const text = usePaused(typed.trim())
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: ['coins', network, text],
    queryFn: ({ signal }) => findCoins(NETWORKS[network], text, signal),
    enabled: !!readCoin(text),
    meta: { passing: true },
    staleTime: 5 * 60_000,
  })
  /** Said from the first letter: they've stopped typing in a moment, and then Stellar is asked. */
  const looking = isFetching || (!!typed.trim() && typed.trim() !== text)
  if (picked) return <AddCoin coin={picked} back={() => setPicked(undefined)} />

  const mine = new Set(home?.coins.map((c) => c.id))
  const full = (home?.coins.length ?? 0) >= MOST_COINS
  if (full)
    return (
      <Page title={t`No room for another coin`} back="/" end={<Net />} rest={<Rest asks />}>
        <p className="wl-say">
          <Trans>This wallet holds {MOST_COINS} at most.</Trans>
        </p>
        <div className="wl-foot">
          <Button onClick={() => go('/')}>{t`Go back`}</Button>
        </div>
      </Page>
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
    <Page title={t`Add a coin`} back="/" end={<Net />}>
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
      <ul className="mt-3" aria-busy={looking}>
        {first.map((id) => {
          const [code = '', issuer = ''] = id.split(':')
          return (
            <li key={id}>
              {/* Picking one searches for exactly it, so its facts are read fresh from Stellar. */}
              <button type="button" className="wl-row" onClick={() => setTyped(id)}>
                <Logo id={id} code={code} />
                <span className="wl-name">
                  {listed.get(id)?.name ?? code}
                  <small>
                    {listed.get(id)?.name && `${code} · `}
                    {maker({ id, issuer })}
                  </small>
                </span>
                <ChevronRight size={20} />
              </button>
            </li>
          )
        })}
        {list?.map((a) => (
          <li key={a.id}>
            <button type="button" className="wl-row" disabled={mine.has(a.id)} onClick={() => setPicked(a)}>
              <Logo id={a.id} code={a.code} />
              <span className="wl-name">
                {a.code}
                <small>
                  {mine.has(a.id) ? t`You have it` : held(a.holders)}
                  {' · '}
                  {maker(a)}
                </small>
              </span>
              {!mine.has(a.id) && <ChevronRight size={20} />}
            </button>
          </li>
        ))}
        {!list &&
          looking &&
          online &&
          [96, 96].map((w, i) => <Ghost key={i ? 'b' : 'a'} name={w} mark="wl-logo" plain />)}
      </ul>
      {/* What isn’t a name at all gets the same help as a name nobody uses. */}
      {((list && !list.length && !isFetching) || (text && !looking && !readCoin(text))) && (
        <p className="wl-say" role="status">
          {list && `${t`Nobody holds a coin with that name.`} `}
          <Trans>Check the spelling, or paste its maker’s address after it.</Trans>
        </p>
      )}
      <Wrong>{!online ? offline() : isError && t`Couldn’t reach Stellar.`}</Wrong>
      {isError && online && (
        <Button className="mt-3 !h-12 !w-auto self-start" busy={isFetching} onClick={() => void refetch()}>
          {t`Try again`}
        </Button>
      )}
    </Page>
  )
}

function AddCoin({ coin: a, back }: { coin: Asset; back: () => void }) {
  const { wallet, server } = useAroundWallet()
  const { network } = useSaved()
  const { online } = useAround()
  const { busy, problem, ask } = usePasskey()
  const maker = useMaker()
  // The lists are about real money, so they say nothing on the test network.
  const { data: who } = useQuery({
    queryKey: ['known', a.issuer],
    queryFn: async () => (await server.known(a.issuer)) ?? null,
    enabled: network === 'mainnet',
    ...{ refetchInterval: false, meta: { passing: true } },
  })
  const fraud = who?.stop === 'fraud'
  const add = () => ask('change', () => wallet.change({ kind: 'coin', coin: a.id }))
  return (
    <Page
      title={t`Add ${a.code}?`}
      back={back}
      rest={
        <Rest asks={fraud}>
          <Logo id={a.id} code={a.code} />
        </Rest>
      }
      end={<Net />}
    >
      <p className="wl-say">
        {fraud ? t`People have reported whoever made this coin for fraud.` : t`Names can be copied.`}
      </p>
      <Facts>
        <Fact name={t`Made by`} whole={a.issuer}>
          {/* Shortened, it would only say the same thing twice. */}
          {maker(a) === short(a.issuer) ? null : maker(a)}
        </Fact>
        <Fact name={t`Set aside`}>{t`${ltr(`${exact(RESERVE.each)} XLM`)}, still yours`}</Fact>
        {a.freezes && <Fact name={t`Its maker can`}>{t`Freeze it or take it back`}</Fact>}
        {a.asks && <Fact name={t`Before you get any`}>{t`Its maker has to say yes`}</Fact>}
      </Facts>
      <div className="wl-foot">
        <Wrong>{online ? problem : offline()}</Wrong>
        {fraud ? (
          <>
            <Button onClick={back}>{t`Go back`}</Button>
            <TextButton busy={!!busy} disabled={!online} onClick={add}>
              {t`Add it anyway`}
            </TextButton>
          </>
        ) : (
          <Button busy={!!busy} disabled={!online} onClick={add}>
            <Trans>Add {a.code}</Trans> {!busy && <FaceId size={20} />}
          </Button>
        )}
      </div>
    </Page>
  )
}
