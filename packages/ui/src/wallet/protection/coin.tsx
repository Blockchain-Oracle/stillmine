/** Being able to receive one more coin. Anyone can give a coin any name, so who made it is always shown. */
import { MOST_COINS, NETWORKS, RESERVE, USDC } from '@stillmine/core/config'
import { type Asset, findCoins, readCoin } from '@stillmine/core/read/assets'
import { short } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { useDeferredValue, useEffect, useState } from 'react'
import { useAround } from '../../data.tsx'
import { ChevronRight, FaceId } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useHome, useSaved } from '../bindings.tsx'
import { Page } from '../frame.tsx'
import { usePasskey } from '../outside.tsx'
import { exact, Fact, Facts, Ghost, Logo, OFFLINE, Wrong } from '../pieces.tsx'

const SHOWN = 6
const PAUSE = 350
const count = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const held = (n: number) => `${count.format(n)} ${n === 1 ? 'holder' : 'holders'}`

/** What was typed, once they've stopped typing. */
function usePaused(text: string) {
  const [still, setStill] = useState(text)
  useEffect(() => {
    const id = setTimeout(() => setStill(text), PAUSE)
    return () => clearTimeout(id)
  }, [text])
  return useDeferredValue(still)
}

export function CoinPage() {
  const { network } = useSaved()
  const { data: home } = useHome()
  const { online } = useAround()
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
  if (picked) return <AddCoin coin={picked} back={() => setPicked(undefined)} />

  const mine = new Set(home?.coins.map((c) => c.id))
  const full = (home?.coins.length ?? 0) >= MOST_COINS
  const list = data?.filter((a) => a.holders > 0 || a.id === typed.trim()).slice(0, SHOWN)
  return (
    <Page title="Add a coin" back="/">
      <label className="wl-field">
        <span className="sr-only">The coin’s name</span>
        <input
          // biome-ignore lint/a11y/noAutofocus: this page asks one thing
          autoFocus
          className="w-full outline-none placeholder:text-soft"
          placeholder="Name, like AQUA"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          spellCheck={false}
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          enterKeyHint="search"
        />
      </label>
      <ul className="mt-3" aria-busy={isFetching}>
        {list?.map((a) => (
          <li key={a.id}>
            <button
              type="button"
              className="wl-row"
              disabled={mine.has(a.id) || full}
              onClick={() => setPicked(a)}
            >
              <Logo id={a.id} code={a.code} />
              <span className="wl-name">
                {a.code}
                <small>
                  {mine.has(a.id) ? 'You have it' : held(a.holders)}
                  {' · '}
                  {a.id === USDC[network] ? 'Circle' : short(a.issuer)}
                </small>
              </span>
              {!mine.has(a.id) && <ChevronRight size={20} />}
            </button>
          </li>
        ))}
        {!list &&
          isFetching &&
          [96, 96].map((w, i) => <Ghost key={i ? 'b' : 'a'} name={w} mark="wl-logo" plain />)}
      </ul>
      {/* What isn’t a name at all gets the same help as a name nobody uses. */}
      {((list && !list.length && !isFetching) || (text && !readCoin(text))) && (
        <p className="wl-say" role="status">
          {list && 'Nobody holds a coin with that name. '}Check the spelling, or paste its maker’s address
          after it.
        </p>
      )}
      <Wrong>
        {full
          ? `That’s ${MOST_COINS} coins, the most this wallet can hold.`
          : !online
            ? OFFLINE
            : isError && 'Couldn’t reach Stellar.'}
      </Wrong>
      {isError && online && (
        <div className="wl-foot">
          <Button onClick={() => void refetch()}>Try again</Button>
        </div>
      )}
    </Page>
  )
}

function AddCoin({ coin: a, back }: { coin: Asset; back: () => void }) {
  const { wallet } = useAroundWallet()
  const { network } = useSaved()
  const { online } = useAround()
  const { busy, problem, ask } = usePasskey()
  const circle = a.id === USDC[network]
  return (
    <Page title={`Add ${a.code}?`} back={back}>
      <p className="wl-say">Names can be copied. Check who made it.</p>
      <Facts>
        <Fact name="Made by" whole={a.issuer}>
          {circle ? 'Circle' : short(a.issuer)}
        </Fact>
        <Fact name="Held by">
          {held(a.holders).replace(/ holders?/, a.holders === 1 ? ' address' : ' addresses')}
        </Fact>
        <Fact name="Set aside">{exact(RESERVE.each)} XLM, still yours</Fact>
        {a.freezes && <Fact name="Its maker can">Freeze it or take it back</Fact>}
        {a.asks && <Fact name="Before you get any">Its maker has to say yes</Fact>}
      </Facts>
      <div className="wl-foot">
        <Wrong>{online ? problem : OFFLINE}</Wrong>
        <Button
          busy={!!busy}
          disabled={!online}
          onClick={() => ask('change', () => wallet.change({ kind: 'coin', coin: a.id }))}
        >
          Add {a.code} {!busy && <FaceId size={20} />}
        </Button>
      </div>
    </Page>
  )
}
