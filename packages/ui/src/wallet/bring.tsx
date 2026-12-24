/** Bringing in an address someone already has: its words, which address it is, and what will change on it. */
import type { Found, Place } from '@stillmine/core/bring'
import { readTyped } from '@stillmine/core/bring/words'
import { MOST_COINS, NETWORKS, RESERVE, SET_ASIDE, TIME } from '@stillmine/core/config'
import { toUnits } from '@stillmine/core/money'
import type { Account } from '@stillmine/core/read'
import { STOP, short, typedProblem } from '@stillmine/core/words'
import { type FormEvent, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { AlertCircle, ArrowDown, ChevronRight, FaceId, ShieldTick, Wallet } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { useAroundWallet, useNetwork, useWaited } from './bindings.tsx'
import { Title } from './frame.tsx'
import { NewKey } from './newkey.tsx'
import { Around, canTake, Mark, usePasskey } from './outside.tsx'
import { brief, CopyButton, exact, Fact, Facts, OFFLINE, TextButton, Wrong } from './pieces.tsx'
import { useTyped, WordsField } from './words-field.tsx'

export default function Bring({ onBack, onCreate }: { onBack: () => void; onCreate?: () => void }) {
  const { wallet } = useAroundWallet()
  const network = useNetwork()
  const { online } = useAround()
  const typing = useTyped()
  const [accounts, setAccounts] = useState<Account[]>()
  const [owner, setOwner] = useState<string>()
  /** The wallet these words are a backup key of. */
  const [ours, setOurs] = useState<string>()
  const passkey = usePasskey()
  const [, go] = useLocation()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()

  // Leaving wipes what was typed. Except into the next step, which seals it to the new passkey.
  useEffect(
    () => () => {
      if (wallet.get().phase !== 'checking-key') wallet.forget()
    },
    [wallet],
  )

  const find = async (e?: FormEvent) => {
    e?.preventDefault()
    const typed = readTyped(typing.text, true)
    typing.setLeft(true)
    if (!online || (typed.is !== 'words' && typed.is !== 'secret')) return
    setBusy(true)
    setProblem(undefined)
    try {
      // 24 words can be an old wallet's, or our own backup words. They look the same, so both are asked.
      const [all, found] = await Promise.all([
        wallet.bring(network, typed),
        typed.is === 'words' ? wallet.whose(network, typed.words) : undefined,
      ])
      if (found?.done) {
        setBusy(false)
        return setOurs(found.owner)
      }
      const xlm = (a: Account) => toUnits(a.coins.find((c) => c.id === 'native')?.amount ?? '0')
      all.sort((a, b) => (xlm(a) < xlm(b) ? 1 : -1))
      setAccounts(all)
      if (all.length === 1) setOwner(all[0]?.address)
    } catch {
      setProblem('Couldn’t reach Stellar. Try again.')
    }
    setBusy(false)
  }

  if (ours)
    return (
      <NewKey
        title="Found your wallet"
        owner={ours}
        busy={!!passkey.busy}
        problem={online ? passkey.problem : OFFLINE}
        onBack={() => setOurs(undefined)}
        ask={passkey.ask}
        onReady={(fresh) =>
          passkey.ask('new-key', async () => {
            await wallet.restore(fresh)
            go('/', { replace: true })
          })
        }
      />
    )
  if (owner)
    return (
      <Changes
        key={owner}
        owner={owner}
        words={typing.typed.is === 'words'}
        onBack={() => {
          setOwner(undefined)
          if (accounts?.length === 1) setAccounts(undefined)
        }}
      />
    )
  if (accounts && !accounts.length)
    return (
      <Around onBack={() => setAccounts(undefined)}>
        <Mark asks>
          <AlertCircle size={26} />
        </Mark>
        <Title className="wl-title !mt-5">No wallet found</Title>
        <p className="wl-say">
          {NETWORKS[network].friendbot && 'This is the test network, so real money doesn’t show here. '}
          {typing.typed.is === 'secret'
            ? 'Nobody has sent anything to this key’s address.'
            : 'If you know there’s one, use its secret key instead. It starts with S.'}
        </p>
        <div className="wl-foot">
          <Button onClick={() => setAccounts(undefined)}>Try something else</Button>
          {onCreate && <TextButton onClick={onCreate}>Create a new wallet</TextButton>}
        </div>
      </Around>
    )
  if (accounts)
    return (
      <Around onBack={() => setAccounts(undefined)}>
        <Title>Which address?</Title>
        <p className="wl-say">
          These words made {accounts.length} addresses. You can bring in the others later.
        </p>
        <ul className="mt-3">
          {accounts.map((a) => (
            <li key={a.address}>
              <button type="button" className="wl-row" onClick={() => setOwner(a.address)}>
                <span className="wl-mark">
                  <Wallet size={20} />
                </span>
                <span className="wl-name">
                  {short(a.address)}
                  <small>
                    {holds(a)}
                    {!a.oldKey && '. Old key already off'}
                  </small>
                </span>
                <ChevronRight size={20} />
              </button>
            </li>
          ))}
        </ul>
      </Around>
    )

  const missing = typedProblem(typing.typed)
  return (
    <Around onBack={onBack}>
      <Title>Bring in your wallet</Title>
      <p className="wl-say">Type its recovery words, its secret key, or your Stillmine backup words.</p>
      <form onSubmit={find} className="contents" autoComplete="off">
        <WordsField of={typing} wrong={online ? problem : OFFLINE} onEnter={find}>
          <p>
            {/^\s*s[a-z2-7]{20}/i.test(typing.text)
              ? 'It stays on this device. We never see it.'
              : 'They stay on this device. We never see them.'}
          </p>
        </WordsField>
        <div className="wl-foot">
          <Button type="submit" busy={busy} disabled={!!missing || !online}>
            {busy ? 'Looking' : (missing?.button ?? (problem ? 'Try again' : 'Continue'))}
          </Button>
        </div>
      </form>
    </Around>
  )
}

const holds = ({ coins }: Account) => {
  const others = coins.filter((c) => c.id !== 'native' && Number(c.amount) > 0)
  const xlm = `${brief(coins.find((c) => c.id === 'native')?.amount ?? '0')} XLM`
  return others.length
    ? `${xlm} and ${others.length === 1 ? others[0]?.code : `${others.length} other coins`}`
    : xlm
}

/** Looking again can't change these. */
const CANT: Found['stop'][] = ['off', 'limits', 'makes-a-coin']

function Changes({ owner, words, onBack }: { owner: string; words: boolean; onBack: () => void }) {
  const { wallet } = useAroundWallet()
  const network = useNetwork()
  const { online } = useAround()
  const { busy, problem, ask, say } = usePasskey()
  const [turn, setTurn] = useState(0)
  const [found, setFound] = useState<Found | 'looking' | 'silent'>('looking')
  // biome-ignore lint/correctness/useExhaustiveDependencies: each turn looks again
  useEffect(() => {
    let here = true
    setFound('looking')
    wallet.look(owner).then(
      (f) => here && setFound(f),
      () => here && setFound('silent'),
    )
    return () => {
      here = false
    }
  }, [wallet, owner, turn])
  const again = () => setTurn((n) => n + 1)
  const open = () =>
    void ask('open', async () => {
      const is = await wallet.open(network)
      if (is === 'unfinished') say('That wallet was never finished. Finish it where you started.')
      if (is === 'none') say('That passkey is for another wallet. Try the one you made for this address.')
    })

  if (found === 'looking') return <Looking onBack={onBack} />
  if (found === 'silent')
    return (
      <Around onBack={onBack}>
        <Mark asks>
          <AlertCircle size={26} />
        </Mark>
        <Title className="wl-title !mt-5">Couldn’t check everything</Title>
        <p className="wl-say">
          {online ? 'We didn’t get every answer' : 'You’re offline'}, and we don’t guess about your money.
          Nothing has changed.
        </p>
        <div className="wl-foot">
          <Button onClick={again}>Look again</Button>
        </div>
      </Around>
    )
  if (found.stop)
    return (
      <Around onBack={onBack}>
        <Mark asks={found.stop !== 'safe'}>
          {found.stop === 'safe' ? <ShieldTick size={26} /> : <AlertCircle size={26} />}
        </Mark>
        <Title className="wl-title !mt-5">{STOP[found.stop].title}</Title>
        <p className="wl-say">
          {found.shared
            ? `${found.shared} signs for this address too. Turn that off in the wallet you used it with, then come back.`
            : STOP[found.stop].text}
        </p>
        <Facts>
          <Fact name="Your address" whole={owner}>
            {short(owner)}
          </Fact>
        </Facts>
        <div className="wl-foot">
          <Wrong>{problem}</Wrong>
          {found.stop === 'safe' ? (
            <Button busy={!!busy} onClick={open}>
              Open it with my passkey {!busy && <FaceId size={20} />}
            </Button>
          ) : CANT.includes(found.stop) ? (
            <Button onClick={onBack}>Use another address</Button>
          ) : (
            <Button onClick={again}>Look again</Button>
          )}
          {found.stop === 'off' && (
            <TextButton busy={!!busy} onClick={open}>
              Open it with my passkey
            </TextButton>
          )}
        </div>
      </Around>
    )
  if (found.missing > 0n)
    return (
      <Around onBack={onBack}>
        <Mark asks>
          <AlertCircle size={26} />
        </Mark>
        <Title className="wl-title !mt-5">{`It needs ${exact(found.missing)} XLM more`}</Title>
        <p className="wl-say">
          This sets some XLM aside. It stays yours. Send {exact(found.missing)} XLM to this address, then look
          again.
        </p>
        <Facts>
          <Fact name="Your address" whole={owner}>
            {short(owner)}
          </Fact>
        </Facts>
        <div className="wl-foot">
          <CopyButton text={owner} />
          <TextButton onClick={again}>Look again</TextButton>
        </div>
      </Around>
    )
  return (
    <Agree
      found={found}
      words={words}
      onBack={onBack}
      busy={!!busy}
      problem={problem}
      onAgree={(what) =>
        ask('protect', async () => {
          wallet.agree(owner, what)
          await wallet.create(network)
        })
      }
    />
  )
}

function Looking({ onBack }: { onBack: () => void }) {
  const slow = useWaited(TIME.slow)
  return (
    <Around onBack={onBack}>
      <Title>Looking at your address</Title>
      <p className="wl-say" role="status">
        {slow
          ? 'Still reading. An address that’s used a lot takes longer.'
          : 'Reading everything it signed in the last half year. Nothing changes yet.'}
      </p>
      <div className="wl-facts" aria-hidden="true">
        {[96, 80, 112, 56].map((w) => (
          <div key={w}>
            <span className="ghost my-1 h-4" style={{ width: w }} />
            <span className="ghost my-1 h-4" style={{ width: 208 - w }} />
          </div>
        ))}
      </div>
    </Around>
  )
}

const list = (all: string[], most = 2) => {
  const shown = all.length > most + 1 ? all.slice(0, most) : all
  const rest = all.length - shown.length
  const parts = rest ? [...shown, `${rest} more`] : shown
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : (parts[0] ?? '')
}
const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`
/** An amount and its coin, never on two lines. */
const sum = (amount: string, id: string) => `${brief(amount)}\u00a0${codeOf(id)}`
const codeOf = (id: string) => (id === 'native' ? 'XLM' : (id.split(':')[0] ?? id))
const worth = (p: Found['pools'][number]) => p.coins.map((c, i) => sum(p.worth[i] ?? '0', c)).join(' and ')
const day = (at: number) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })

const inside = (p: Place) =>
  p.of === 'coin'
    ? `${p.code ?? 'A coin'} that lives in an app (${short(p.contract)})`
    : `${p.of === 'owes' ? 'A loan' : 'Money'} in ${p.name ?? short(p.contract)}`

/** Nobody says yes to something they weren't shown: whether the end of the page has been in sight. */
function useWhole() {
  const end = useRef<HTMLSpanElement>(null)
  const [seen, setSeen] = useState(false)
  // Before it's painted, or the button would change its words in front of them.
  useLayoutEffect(() => {
    const at = end.current
    const page = at?.closest('.wl-page')
    const foot = at?.nextElementSibling
    if (!at || !page || !foot || seen) return
    const look = () => at.getBoundingClientRect().top <= foot.getBoundingClientRect().top + 4 && setSeen(true)
    look()
    page.addEventListener('scroll', look, { passive: true })
    const sizes = new ResizeObserver(look)
    sizes.observe(page)
    return () => {
      page.removeEventListener('scroll', look)
      sizes.disconnect()
    }
  }, [seen])
  const down = () => {
    const page = end.current?.closest('.wl-page')
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    page?.scrollBy({ top: page.clientHeight * 0.6, behavior: still ? 'auto' : 'smooth' })
  }
  return { end, seen, down }
}

/** Everything that will happen, before anything does. */
function Agree({
  found: f,
  words,
  onBack,
  onAgree,
  busy,
  problem,
}: {
  found: Found
  words: boolean
  onBack: () => void
  onAgree: (what: { dollars: boolean; leave: string[] }) => void
  busy: boolean
  problem?: string
}) {
  const [dollars, setDollars] = useState(f.dollars === 'fits')
  const [out, setOut] = useState(true)
  const taken = f.permissions.filter((p) => !p.stays)
  const kept = f.permissions.filter((p) => p.stays)
  const ready = f.waiting.filter((w) => w.ready)
  const freezes = f.coins.filter((c) => c.freezes && Number(c.amount) > 0)
  const late = f.waiting.filter((w) => !w.ready)
  /** What the new key can't move. It isn't lost: leaving Stillmine turns the old key back on. */
  const behind = [
    ...(f.left.length ? [`${list(f.left.map((c) => c.code))} (we can hold ${MOST_COINS} coins)`] : []),
    ...f.places.map(inside),
  ]
  const aside = SET_ASIDE + (dollars ? RESERVE.each : 0n)
  const { end, seen, down } = useWhole()
  const test = NETWORKS[useNetwork()].friendbot

  return (
    <Around onBack={busy ? undefined : onBack}>
      <Title>Make it quantum-safe</Title>
      <p className="wl-say">
        A passkey, your face or fingerprint, becomes the only key. The address stays the same.
      </p>
      {!!behind.length && (
        <div className="wl-note">
          <h2 className="font-semibold">Move these to another address first</h2>
          <p>After this you can’t, unless you leave Stillmine.</p>
          <ul className="mt-2 grid gap-1">
            {behind.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
      )}
      <Facts>
        <Fact name="Your address">{short(f.owner)}</Fact>
        <Fact name="Your coins">{list(f.coins.map((c) => c.code))}</Fact>
        <Fact name={words ? 'Your old words' : 'Your old key'}>Won’t open this address</Fact>
        {!!f.offers.length && <Fact name="Open offers">{f.offers.length} will be cancelled</Fact>}
        {!!taken.length && <Fact name="Old permissions">{taken.length} will end</Fact>}
        {!!ready.length && (
          <Fact name="Money waiting for you">
            {list(ready.map((w) => sum(w.amount, w.coin)))}, we’ll pick it up
          </Fact>
        )}
        <Fact name="Cost">{f.cost > 0n ? `Up to ${exact(f.cost)} XLM, to Stellar` : 'None. We pay it.'}</Fact>
        <Fact name="Set aside">{exact(aside)} XLM, still yours</Fact>
      </Facts>
      {!!taken.length && (
        <details className="wl-more">
          <summary>
            <ChevronRight size={16} />
            Who can take your coins today
          </summary>
          <ul>
            {taken.map((p) => (
              <li key={[p.contract, p.to, p.of, p.item].join()}>{canTake(p)}</li>
            ))}
          </ul>
        </details>
      )}
      {f.dollars === 'fits' && (
        <Choice
          on={dollars}
          onChange={setDollars}
          title="Accept digital dollars"
          note="USDC. Sets half an XLM of that aside"
        />
      )}
      {!!f.pools.length && (
        <Choice
          on={out}
          onChange={setOut}
          title="Take my money out of the pool"
          note={`${list(f.pools.map(worth))}. ${out ? 'Only possible now' : 'It stays there until you leave Stillmine'}`}
        />
      )}
      {!!late.length && (
        <Stays title="Not ready to be picked up. Wait for it, or leave it behind.">
          {late.map((w) => `${sum(w.amount, w.coin)} sent to you`)}
        </Stays>
      )}
      {!!kept.length && (
        <Stays title="Permissions we can’t end. Send that coin to another address to stop it.">
          {kept.map(canTake)}
        </Stays>
      )}
      <p className="wl-first">
        Money inside other apps may not show here. Take it out first, because that needs your old key.
      </p>
      <details className="wl-more">
        <summary>
          <ChevronRight size={16} />
          More to know
        </summary>
        <ul>
          <li>This makes your key quantum-safe. Stellar’s own network isn’t yet.</li>
          {f.signsFor.length ? (
            <li>
              {words ? 'These words also sign' : 'This key also signs'} for{' '}
              {many(f.signsFor.length, 'other address', 'other addresses')}. Keep them safe.
            </li>
          ) : (
            words && <li>Your old words still open any other address made from them. Keep them safe.</li>
          )}
          {!!freezes.length && (
            <li>
              Whoever makes {list(freezes.map((c) => c.code))} can freeze it or take it back, before and after
              this.
            </li>
          )}
          {test && <li>This is the test network. On the main network your old key still works.</li>}
          <li>
            We checked what this address signed since {day(f.since.signed)}, and what others sent for it since{' '}
            {day(f.since.sent)}.
          </li>
        </ul>
      </details>
      <span ref={end} />
      <div className="wl-foot">
        <Wrong>{problem}</Wrong>
        {seen ? (
          <Button
            busy={busy}
            onClick={() => onAgree({ dollars, leave: out ? f.pools.map((p) => p.id) : [] })}
          >
            Make it quantum-safe {!busy && <FaceId size={20} />}
          </Button>
        ) : (
          <Button onClick={down}>
            See the rest <ArrowDown size={20} />
          </Button>
        )}
      </div>
    </Around>
  )
}

const Stays = ({ title, children }: { title: string; children: string[] }) => (
  <section className="wl-stays">
    <h2>{title}</h2>
    <ul>
      {children.map((s) => (
        <li key={s}>{s}</li>
      ))}
    </ul>
  </section>
)

const Choice = ({
  on,
  onChange,
  title,
  note,
}: {
  on: boolean
  onChange: (on: boolean) => void
  title: string
  note: string
}) => (
  <label className="wl-choice">
    <span>
      {title}
      <small>{note}</small>
    </span>
    <input
      type="checkbox"
      role="switch"
      aria-checked={on}
      checked={on}
      onChange={(e) => onChange(e.target.checked)}
    />
  </label>
)
