/**
 * The $500 bounty's own page. It's one screen: what's in the wallet right now, how long is left, the wallet's secret
 * key, and the address that key belongs to.
 */
import './hack.css'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { NETWORKS } from '@stillmine/core/config'
import { locale } from '@stillmine/core/say'
import usdc from '@stillmine/ui/logos/usdc.svg'
import { drawn } from '@stillmine/ui/shape'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Away } from '../away.tsx'
import { type Bounty, ends, PRIZE } from '../bounty.ts'
import { Clock, Rolls } from '../clock.tsx'
import { Stellar } from '../marks.tsx'
import { type Live, useLive } from './live.ts'
import { addressOf } from './pair.ts'
import { Rules, Why } from './sheets.tsx'
import { Weave } from './weave.tsx'

/** Whether this device has worked out the address from the key itself, and got the one that's shown. */
function useChecked(key?: string, address?: string) {
  const [made, setMade] = useState<string>()
  useEffect(() => {
    let here = true
    if (key) void addressOf(key).then((a) => here && setMade(a))
    return () => {
      here = false
    }
  }, [key])
  return !!key && !!address && made === address
}

const number = (n: number, least = 0, most = least) =>
  new Intl.NumberFormat(locale(), { minimumFractionDigits: least, maximumFractionDigits: most }).format(n)
const moment = (at: number) =>
  new Date(at).toLocaleString(locale(), { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

export default function Page({ it, dark }: { it: Bounty; dark: boolean }) {
  const [why, rules] = [useRef<HTMLDialogElement>(null), useRef<HTMLDialogElement>(null)]
  const { key, address, is } = it
  const checked = useChecked(key, address)
  const { name, explorer } = NETWORKS[it.network]
  const real = it.network === 'mainnet'
  useEffect(() => {
    const before = document.title
    document.title = `${t`The $500 bounty`} · Stillmine`
    return () => {
      document.title = before
    }
  }, [])

  const live = useLive(it)
  const there = !!key && !!address
  // Before it opens, what will be in it.
  const dollars = there ? (live.holds ?? it.holds) : PRIZE
  const end = ends(it)
  const prize = { sum: (is === 'open' && dollars) || PRIZE, real }
  const intro = {
    soon: t`We’ll even give you its secret key. On an ordinary Stellar wallet, that’s all you’d need.`,
    open: t`We even give you its secret key. On an ordinary Stellar wallet, that’s all you’d need.`,
    held: t`Everybody had its secret key for 14 days. On an ordinary Stellar wallet, that’s all you’d need.`,
    moved: t`We’re finding out how, and we’ll write it down here.`,
  }[is]
  const when =
    is === 'soon'
      ? it.opens
        ? t`Opens ${moment(it.opens)}`
        : t`Soon`
      : is === 'open'
        ? end && t`Ends ${moment(end)}`
        : is === 'held'
          ? t`The 14 days are over`
          : it.went && t`It left ${moment(it.went)}`

  return (
    <main className="hk" data-place={dark ? 'bounty' : 'yellow'} data-is={is}>
      <div className="hk-line">
        <h1>
          {is === 'held' ? (
            <Trans>
              <span>Nobody</span>{' '}
              <span>
                took the <Money {...prize} />
              </span>
            </Trans>
          ) : is === 'moved' ? (
            <Trans>
              <span>Somebody</span>{' '}
              <span>
                took the <Money {...prize} />
              </span>
            </Trans>
          ) : (
            <Trans>
              <span>Hack our wallet.</span>{' '}
              <span>
                Keep the <Money {...prize} />
              </span>
            </Trans>
          )}
        </h1>
        <Worth dollars={dollars} lumen={live.lumen} real={real} is={is} />
        <p className="hk-intro">{intro}</p>
        {when && <p className="hk-when">{when}</p>}
      </div>
      <Clock it={it} />
      <div className="hk-card">
        <Row
          mark={<KeyMark />}
          label={there ? t`Its secret key` : t`Its secret key goes here`}
          text={key ?? shut('S')}
          copies={key && t`Copy the key`}
          main
        />
        <Row
          mark={<Face of={address ?? 'G'} />}
          face
          label={there ? t`The address it belongs to` : t`And the address it belongs to`}
          text={address ?? shut('G')}
          copies={address && t`Copy the address`}
        >
          {address && <Away to={`${explorer}/account/${address}`}>{t`See it on Stellar`}</Away>}
        </Row>
      </div>
      <div className="hk-foot">
        <Now live={live} real={real} name={name} />
        <p className="hk-more">
          <button type="button" onClick={() => why.current?.showModal()}>
            {t`Why can you publish the key?`}
          </button>
          <button type="button" onClick={() => rules.current?.showModal()}>{t`The rules`}</button>
        </p>
      </div>
      <Weave
        cut={is === 'moved'}
        checked={checked}
        says={t`Checked on this device: the key belongs to this address`}
      />
      <Why at={why} />
      <Rules at={rules} network={name} />
    </main>
  )
}

/** The balance, in the headline: our two lines are tied round it. */
const Money = ({ sum, real }: { sum: number; real: boolean }) => (
  <span className="hk-money" dir="ltr">
    {real && '$'}
    <Rolls text={real ? sum.toFixed(2) : number(sum)} />
    {!real && <small>USDC</small>}
  </span>
)

/** What's in the wallet now, in its own coin and in lumens. */
function Worth(p: {
  dollars: number | undefined
  lumen: number | undefined
  real: boolean
  is: Bounty['is']
}) {
  if (!p.real) return <p className="hk-worth">{t`Testnet coins are worth nothing`}</p>
  if (p.dollars === undefined) return <p className="hk-worth">{t`Stellar can’t be reached right now`}</p>
  // It was ours again once the two weeks were over.
  if (p.is === 'held' && p.dollars === 0) return <p className="hk-worth">{t`We’ve taken it back since`}</p>
  return (
    <p className="hk-worth">
      <span className="hk-held">{p.is === 'soon' ? t`What will be in it` : t`In it right now`}</span>
      <span dir="ltr">
        <img src={usdc} alt="" width={22} height={22} />
        {number(p.dollars, 0, 2)} USDC
      </span>
      {/* Its place is there from the start, so nothing moves when the price comes. */}
      {p.dollars !== 0 && (
        <span dir="ltr" data-here={p.lumen && p.dollars ? '' : undefined}>
          <i>≈</i>
          <span className="hk-xlm">
            <Stellar />
          </span>
          <Rolls text={number(p.dollars / (p.lumen ?? 1), 2)} />
          XLM
        </span>
      )}
    </p>
  )
}

/** Stellar as it is this moment. */
function Now({ live, real, name }: { live: Live; real: boolean; name: string }) {
  if (live.lost) return <p className="hk-now">{t`Stellar can’t be reached right now`}</p>
  return (
    <p className="hk-now">
      <span>{t`Stellar ${name}, live`}</span>
      {live.block && (
        <span>
          {t({ message: 'Block', comment: 'Before the number of Stellar’s newest block' })}
          <Rolls text={number(live.block)} />
        </span>
      )}
      {real && live.lumen && (
        <span dir="ltr">
          1 XLM =<Rolls text={`$${live.lumen.toFixed(5)}`} />
        </span>
      )}
    </p>
  )
}

/** Before it opens there's no key here at all, only its first letter: every one starts with it. */
const shut = (first: string) => first + '•'.repeat(55)

function Row(p: {
  mark: ReactNode
  face?: boolean
  label: string
  text: string
  /** What its button is called, when there's something to copy. */
  copies: string | undefined
  main?: boolean
  children?: ReactNode
}) {
  return (
    <div className="hk-row">
      <span className="hk-mark" data-face={p.face ? '' : undefined}>
        {p.mark}
      </span>
      <h2>{p.label}</h2>
      {p.children}
      <p className="hk-code" dir="ltr">
        {(p.text.match(/.{1,4}/g) ?? []).map((four, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: Fourteen groups, always in this order.
          <span key={`${i} ${four}`}>{four}</span>
        ))}
      </p>
      {p.copies && <Copies text={p.text} says={p.copies} main={p.main} />}
    </div>
  )
}

function Copies({ text, says, main }: { text: string; says: string; main: boolean | undefined }) {
  const [done, setDone] = useState(false)
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => {
        setDone(true)
        setTimeout(() => setDone(false), 1600)
      },
      // It never says Copied when it wasn't.
      () => undefined,
    )
  return (
    <button
      type="button"
      className="fr-btn hk-copy"
      data-quiet={main ? undefined : ''}
      data-done={done ? '' : undefined}
      aria-label={done ? t`Copied` : says}
      onClick={() => void copy()}
    >
      <span>{t`Copy`}</span>
      <span>{t`Copied`}</span>
    </button>
  )
}

const KeyMark = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="8" cy="15.5" r="4.5" />
    <path d="M11.3 12.2 19.5 4M16 7.5l3 3M13.4 10.1l2 2" />
  </svg>
)
/** The address's own picture, the one the wallet draws for it. */
const Face = ({ of }: { of: string }) => (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <path d={drawn(of, false, false)} />
  </svg>
)
