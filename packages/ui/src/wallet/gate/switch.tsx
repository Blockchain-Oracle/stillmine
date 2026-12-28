/** Switching an address to a new key, one thing at a time: what ends, what stays, what their wallet will ask. */
import { plural, t } from '@lingui/core/macro'
import type { Found, Place } from '@stillmine/core/bring'
import { asksOf } from '@stillmine/core/bring/count'
import { MOST_COINS, NETWORKS, RESERVE, SET_ASIDE, TIME } from '@stillmine/core/config'
import { day, listed, ltr } from '@stillmine/core/say'
import type { Looking as Connected } from '@stillmine/core/wallet'
import { STOP, short } from '@stillmine/core/words'
import { type ReactNode, useEffect, useState } from 'react'
import { useAround } from '../../data.tsx'
import { Clock } from '../../icons/bold.tsx'
import { Warning } from '../../icons/bold-find.tsx'
import { Out } from '../../icons/bold-safe.tsx'
import { ChevronRight, FaceId, type Icon, Key } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useNetwork, useWaited } from '../bindings.tsx'
import { TheirLogo } from '../connect.tsx'
import { Face } from '../face.tsx'
import { canTake, usePasskey } from '../outside.tsx'
import { brief, CopyButton, exact, Logo, SeeRest, TextButton, Wrong } from '../pieces.tsx'
import { useWhole } from '../whole.ts'
import { Fact, Facts, Todo } from './facts.tsx'
import { Figure } from './figure.tsx'
import { Gate } from './gate.tsx'
import type { TaleId } from './lines.ts'
import { isLight, Told } from './told.tsx'
import { Whose } from './whose.tsx'

/** Looking again can't change these. */
const CANT: Found['stop'][] = ['off', 'limits', 'makes-a-coin']

export function Switch({
  owner,
  words,
  by,
  others,
  onBack,
}: {
  owner: string
  /** Its words were typed here. Otherwise a key was, or it's still in the wallet they connected. */
  words: boolean
  by?: Connected['by'] | undefined
  /** The other addresses the same words still open. */
  others: string[]
  onBack: () => void
}) {
  const { wallet } = useAroundWallet()
  const network = useNetwork()
  const { online } = useAround()
  const { busy, problem, ask, say } = usePasskey()
  const [turn, setTurn] = useState(0)
  const [found, setFound] = useState<Found | 'looking' | 'silent'>('looking')
  const slow = useWaited(TIME.slow, found === 'looking')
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
      if (is === 'unfinished') say(t`That wallet was never finished. Finish it where you started.`)
      if (is === 'none') say(t`That passkey is for another wallet. Try the one you made for this address.`)
    })
  const its = { of: owner, art: <Figure of={owner} />, under: <Whose owner={owner} />, onBack }

  if (found === 'looking')
    return (
      <Gate
        {...its}
        art={<Figure of={owner} reads />}
        title={t`Looking at your address`}
        says={
          slow
            ? t`Still reading. A busy address takes longer.`
            : t`Everything it signed in half a year. Nothing changes yet.`
        }
      />
    )
  if (found === 'silent')
    return (
      <Gate
        {...its}
        title={t`Couldn’t check everything`}
        says={
          online ? t`Some answers never came. Nothing has changed.` : t`You’re offline. Nothing has changed.`
        }
        acts={<Button onClick={again}>{t`Look again`}</Button>}
      />
    )
  if (found.stop)
    return (
      <Gate
        {...its}
        {...(found.stop === 'safe' && { art: <Figure of={owner} lit closes /> })}
        title={STOP[found.stop].title}
        says={
          found.shared
            ? t`${found.shared} is on for this address. Turn it off there, then come back.`
            : STOP[found.stop].text
        }
        acts={
          <>
            <Wrong>{problem}</Wrong>
            {found.stop === 'safe' ? (
              <Button busy={!!busy} onClick={open}>
                {!busy && <FaceId size={22} />} {t`Open it with my passkey`}
              </Button>
            ) : CANT.includes(found.stop) ? (
              <Button onClick={onBack}>{by ? t`Go back` : t`Use another address`}</Button>
            ) : (
              <Button onClick={again}>{t`Look again`}</Button>
            )}
            {found.stop === 'off' && (
              <TextButton busy={!!busy} onClick={open}>
                {t`Open it with my passkey`}
              </TextButton>
            )}
          </>
        }
      />
    )
  if (found.missing > 0n)
    return (
      <Gate
        {...its}
        title={t`Send it ${ltr(`${exact(found.missing)} XLM`)} more`}
        says={t`It’s set aside, and stays yours.`}
        acts={
          <>
            <CopyButton text={owner} />
            <TextButton onClick={again}>{t`Look again`}</TextButton>
          </>
        }
      />
    )
  return (
    <Agree
      {...{ found, owner, words, by, others, onBack, problem }}
      busy={!!busy}
      onAgree={(what) =>
        ask('protect', async () => {
          wallet.agree(owner, what)
          await wallet.create(network)
        })
      }
    />
  )
}

const list = (all: string[], most = 2) => {
  const shown = all.length > most + 1 ? all.slice(0, most) : all
  const rest = all.length - shown.length
  return listed(rest ? [...shown, plural(rest, { one: '# more', other: '# more' })] : shown)
}
/** An amount and its coin, never on two lines. */
const sum = (amount: string, id: string) => ltr(`${brief(amount)}\u00a0${codeOf(id)}`)
const codeOf = (id: string) => (id === 'native' ? 'XLM' : (id.split(':')[0] ?? id))
const worth = (p: Found['pools'][number]) => listed(p.coins.map((c, i) => sum(p.worth[i] ?? '0', c)))

const inside = (p: Place) =>
  p.of === 'coin'
    ? p.code
      ? t`${p.code} that lives in an app (${short(p.contract)})`
      : t`A coin that lives in an app (${short(p.contract)})`
    : p.of === 'owes'
      ? t`A loan in ${p.name ?? short(p.contract)}`
      : t`Money in ${p.name ?? short(p.contract)}`

interface Page {
  name: string
  title: string
  says?: string
  /** The picture that says the title. Without one there's only its face. */
  tells?: TaleId
  body: ReactNode
}

/** Everything that will happen, before anything does. */
function Agree({
  found: f,
  owner,
  words,
  by,
  others,
  onBack,
  onAgree,
  busy,
  problem,
}: {
  found: Found
  owner: string
  words: boolean
  by: Connected['by'] | undefined
  others: string[]
  onBack: () => void
  onAgree: (what: { dollars: boolean; leave: string[] }) => void
  busy: boolean
  problem: string | undefined
}) {
  const [dollars, setDollars] = useState(f.dollars === 'fits')
  const [out, setOut] = useState(true)
  const [at, setAt] = useState(0)
  const taken = f.permissions.filter((p) => !p.stays)
  const kept = f.permissions.filter((p) => p.stays)
  const ready = f.waiting.filter((w) => w.ready)
  const freezes = f.coins.filter((c) => c.freezes && Number(c.amount) > 0)
  const late = f.waiting.filter((w) => !w.ready)
  /** What the new key can't move. It isn't lost: leaving Stillmine turns the old key back on. */
  const behind = [
    ...(f.left.length ? [t`${list(f.left.map((c) => c.code))} (we can hold ${MOST_COINS} coins)`] : []),
    ...f.places.map(inside),
  ]
  const opens = new Set([...(f.signsFor ?? []), ...others]).size
  /** Stellar's account service was down, and only that one knows. */
  const mayOpen = !opens && !f.signsFor
  /** What they have to do or know before anything else. */
  const first: { Icon: Icon; title: string; text?: string; all: string[] }[] = [
    ...(behind.length
      ? [{ Icon: Out, title: t`Move these out first`, text: t`Afterwards you can’t.`, all: behind }]
      : []),
    ...(late.length
      ? [
          {
            Icon: Clock,
            title: t`Not ready yet. Wait, or leave it behind`,
            all: late.map((w) => t`${sum(w.amount, w.coin)} sent to you`),
          },
        ]
      : []),
    ...(kept.length
      ? [{ Icon: Warning, title: t`We can’t end these. Move the coin to stop them`, all: kept.map(canTake) }]
      : []),
    ...(opens || mayOpen
      ? [
          {
            Icon: Key,
            title: words ? t`Keep your old words` : t`Keep your old key`,
            text: mayOpen
              ? t`If you have more addresses, it may still open those.`
              : words
                ? plural(opens, {
                    one: 'They still open # other address.',
                    other: 'They still open # other addresses.',
                  })
                : plural(opens, {
                    one: 'It still opens # other address.',
                    other: 'It still opens # other addresses.',
                  }),
            all: [],
          },
        ]
      : []),
  ]
  const aside = ltr(`${exact(SET_ASIDE + (dollars ? RESERVE.each : 0n))} XLM`)
  const leave = out ? f.pools.map((p) => p.id) : []
  const test = NETWORKS[useNetwork()].friendbot
  const theirs = by && <TheirLogo of={by} />
  const asks = asksOf(f, leave.length)

  const pages: Page[] = [
    ...(first.length
      ? [
          {
            name: 'first',
            title: t`Before you switch`,
            body: (
              <ul className="gt-todo gt-body">
                {first.map((f) => (
                  <Todo key={f.title} {...f} />
                ))}
              </ul>
            ),
          },
        ]
      : []),
    {
      name: 'ends',
      title: words ? t`Your old words stop working` : t`Your old key stops working`,
      says: t`Your face or finger takes over, with a key that’s quantum-safe.`,
      tells: 'ends',
      body: (
        <div className="gt-body">
          <Facts>
            <Fact name={t`Set aside`}>{t`${aside}, still yours`}</Fact>
            <Fact name={t`Fee`}>
              {f.cost > 0n ? t`Up to ${ltr(`${exact(f.cost)} XLM`)}` : t`Nothing. We pay it`}
            </Fact>
            {!!f.offers.length && (
              <Fact name={t`Open offers`}>
                {plural(f.offers.length, { one: '# cancelled', other: '# cancelled' })}
              </Fact>
            )}
            {!!taken.length && (
              <Fact name={t`Old permissions`}>
                {plural(taken.length, { one: '# ended', other: '# ended' })}
              </Fact>
            )}
            {!!ready.length && (
              <Fact name={t`Waiting for you`}>
                {t`${list(ready.map((w) => sum(w.amount, w.coin)))}, picked up`}
              </Fact>
            )}
          </Facts>
          {!!taken.length && (
            <details className="wl-more">
              <summary>
                <ChevronRight size={16} />
                {t`Who can take your coins today`}
              </summary>
              <ul>
                {taken.map((p) => (
                  <li key={[p.contract, p.to, p.of, p.item].join()}>{canTake(p)}</li>
                ))}
              </ul>
            </details>
          )}
          <p className="gt-small">{t`Money in other apps? Take it out first. That needs your old key.`}</p>
        </div>
      ),
    },
    {
      name: 'stays',
      title: t`Everything else stays`,
      says: t`These 56 letters are still your address, so nobody has to be told.`,
      tells: f.coins.length > 1 ? 'stays' : 'staysOne',
      body: (
        <div className="gt-body">
          <Facts>
            <Fact name={t`Your money`}>{t`Isn’t moved`}</Fact>
            <Fact name={t`Leaving Stillmine`}>{t`Any time, with a new key`}</Fact>
            {test && (
              <Fact name={NETWORKS.mainnet.name}>
                {words ? t`Old words still work` : t`Old key still works`}
              </Fact>
            )}
          </Facts>
          {f.dollars === 'fits' && (
            <Choice
              on={dollars}
              onChange={setDollars}
              title={t`Accept digital dollars`}
              note={t`USDC. Half an XLM of that`}
            />
          )}
          {!!f.pools.length && (
            <Choice
              on={out}
              onChange={setOut}
              title={t`Take my pool money out`}
              note={`${list(f.pools.map(worth))}. ${out ? t`Only possible now` : t`Stuck there while you’re here`}`}
            />
          )}
          <details className="wl-more">
            <summary>
              <ChevronRight size={16} />
              {t`More to know`}
            </summary>
            <ul>
              <li>{t`Your key becomes quantum-safe. Stellar’s own network isn’t yet.`}</li>
              {!opens && words && (
                <li>{t`Your old words still open any other address made from them. Keep them safe.`}</li>
              )}
              {!!freezes.length && (
                <li>
                  {t`Whoever makes ${list(freezes.map((c) => c.code))} can freeze it or take it back, before and after this.`}
                </li>
              )}
              <li>
                {t`Checked back to ${day(f.since.signed)} for what it signed, and ${day(f.since.sent)} for what others sent.`}
              </li>
            </ul>
          </details>
        </div>
      ),
    },
    ...(by
      ? [
          {
            name: 'asks',
            title: plural(asks.tidy + asks.ends + asks.allow + asks.off, {
              one: `${by.name} will ask you # time`,
              other: `${by.name} will ask you # times`,
            }),
            says: [
              t`They look alike there. If it ever asks for something else, say no.`,
              by.phone ? t`Stay in ${by.name} until the last one.` : '',
            ].join(' '),
            tells:
              asks.tidy + asks.ends + asks.allow + asks.off > 1 ? ('signs' as const) : ('signsOnce' as const),
            // Their wallet shows every one of these the same way, so what each does is said here, before the first.
            body: (
              <ol className="hv-steps gt-body">
                {Array.from({ length: asks.tidy }, (_, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: they never change places
                  <li key={`tidy ${i}`}>{t`Put your address in order`}</li>
                ))}
                {!!asks.ends && (
                  <li>
                    {plural(asks.ends, {
                      one: 'End an old permission',
                      other: 'End # old permissions, one by one',
                    })}
                  </li>
                )}
                <li>{t`Let your new key look after this address`}</li>
                <li>{t`Switch the old key off. It may warn you about this one`}</li>
              </ol>
            ),
          },
        ]
      : []),
  ]
  const now = pages[Math.min(at, pages.length - 1)] as Page
  /** Their own coins, as many as fit beside the face. */
  const [main = { id: 'native', code: 'XLM' }, second = main] = f.coins
  const last = at >= pages.length - 1
  const { end, seen, down } = useWhole(now.name)
  return (
    <Gate
      much
      of={owner}
      step={now.name}
      parts={{ of: pages.length, at }}
      art={
        now.tells ? (
          <Told
            low
            now={now.tells}
            dark={isLight(owner)}
            things={{
              you: <Face of={owner} size={30} />,
              xlm: <Logo id={main.id} code={main.code} />,
              usdc: <Logo id={second.id} code={second.code} />,
              ...(theirs && { them: theirs }),
            }}
          />
        ) : (
          <Figure of={owner} badge={theirs} />
        )
      }
      under={<Whose owner={owner} />}
      onBack={busy ? undefined : at ? () => setAt(at - 1) : onBack}
      title={now.title}
      says={now.says}
      end={end}
      acts={
        <>
          <Wrong>{last && problem}</Wrong>
          {!seen ? (
            <SeeRest onClick={down} />
          ) : last ? (
            <Button busy={busy} onClick={() => onAgree({ dollars, leave })}>
              {!busy && <FaceId size={22} />} {t`Make it quantum-safe`}
            </Button>
          ) : (
            <Button onClick={() => setAt(at + 1)}>{t`Continue`}</Button>
          )}
          <TextButton disabled={busy} onClick={onBack}>{t`Not now`}</TextButton>
        </>
      }
    >
      {now.body}
    </Gate>
  )
}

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
