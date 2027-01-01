/** The bounty fits beside its clock, with the rules a tap away. */
import './dare.css'
import { t } from '@lingui/core/macro'
import { NETWORKS } from '@stillmine/core/config'
import { Lock, XClose } from '@stillmine/ui/icons'
import { useEffect, useRef, useState } from 'react'
import { Away } from '../away.tsx'
import { left, useBounty } from '../bounty.ts'

/** The landing page has a preview. The key, balance, address and rules belong to /bounty. */
export function Dare() {
  return (
    <section className="dare dare-preview" id="bounty" data-place="bounty" aria-labelledby="preview-title">
      <a className="dare-in" href="/bounty">
        <div className="dare-head">
          <h2 id="preview-title">{t`The $500 bounty`}</h2>
        </div>
        <Clock />
        <div className="dare-next">
          <span>{t`500 USDC, in one Stillmine wallet on Stellar`}</span>
          <span className="fr-btn" data-lit>{t`See the bounty`}</span>
        </div>
      </a>
    </section>
  )
}

function Clock() {
  const [it, now] = useBounty()
  const status = {
    soon: t`Opens soon`,
    open: t`Time left`,
    checking: t`Checking the bounty…`,
    unavailable: t`Can’t check the bounty right now.`,
    held: t`14 days are up. The $500 stayed put.`,
    moved: t`The bounty balance changed`,
  }[it.is]
  const units = [t`hours`, t`minutes`, t`seconds`]
  const clock = it.is === 'checking' || it.is === 'unavailable' ? ['––', '––', '––'] : left(it, now)
  return (
    <div className="dare-stage">
      <p role="status">
        {status}
        {it.is === 'soon' && <span>{t`Challenge length`}</span>}
      </p>
      <div className="dare-clock" role="timer" dir="ltr">
        {clock.map((value, i) => (
          <span key={units[i]}>
            <b>{value}</b>
            <span dir="auto">{units[i]}</span>
          </span>
        ))}
      </div>
    </div>
  )
}

export default function Page() {
  const [it] = useBounty()
  const rules = useRef<HTMLDialogElement>(null)
  const title = t`The $500 bounty`
  useEffect(() => {
    const previous = document.title
    document.title = `${title} · Stillmine`
    return () => {
      document.title = previous
    }
  }, [title])
  const waiting = it.is === 'soon' ? <Lock size={20} /> : '—'
  const balance =
    it.usdc && it.xlm ? (
      <b dir="ltr">
        {amount(it.usdc)} USDC <i>·</i> {amount(it.xlm)} XLM
      </b>
    ) : it.is === 'soon' ? (
      t`Revealed at launch`
    ) : (
      '—'
    )
  return (
    <main className="dare" data-place="bounty" aria-labelledby="bounty-title">
      <div className="dare-in">
        <div className="dare-head">
          <h1 id="bounty-title">{title}</h1>
          <button type="button" className="fr-btn" data-dim onClick={() => rules.current?.showModal()}>
            {t`The rules`}
          </button>
        </div>
        <Clock />
        <div className="dare-wallet">
          <div className="dare-row">
            <div>
              <span>{t`Prize`}</span>
              <b dir="ltr">500 USDC</b>
            </div>
            <div>
              <span>{t`Wallet balance`}</span>
              {balance}
            </div>
          </div>
          <Detail label={t`Disabled key`} value={it.key} when={it.is === 'open' ? t`Unavailable` : waiting} />
          <Detail label={t`Stellar address`} value={it.address} when={waiting} />
        </div>
        <div className="dare-foot">
          <span>
            {it.is === 'soon'
              ? t`The key and address appear here when the bounty opens.`
              : t`Stellar Mainnet`}
          </span>
          {it.address && (
            <Away to={`${NETWORKS.mainnet.explorer}/account/${it.address}`}>{t`View on Stellar Expert`}</Away>
          )}
        </div>
      </div>
      <Rules at={rules} />
    </main>
  )
}

/** Keep the exact number of stroops, dropping only trailing zeroes. */
const amount = (s: string) => (s.includes('.') ? s.replace(/\.?0+$/, '') : s)

function Detail({ label, value, when }: { label: string; value?: string; when: React.ReactNode }) {
  const [result, setResult] = useState<'copied' | 'failed'>()
  useEffect(() => {
    if (!result) return
    const id = setTimeout(() => setResult(undefined), 1800)
    return () => clearTimeout(id)
  }, [result])
  return (
    <div className="dare-detail">
      <span>{label}</span>
      {value ? (
        <>
          <code dir="ltr">{value}</code>
          <button
            type="button"
            aria-label={t`Copy ${label}`}
            onClick={() =>
              Promise.resolve()
                .then(() => navigator.clipboard.writeText(value))
                .then(
                  () => setResult('copied'),
                  () => setResult('failed'),
                )
            }
          >
            <span aria-live="polite">
              {result === 'copied' ? t`Copied` : result === 'failed' ? t`Select to copy` : t`Copy`}
            </span>
          </button>
        </>
      ) : (
        <span>{when}</span>
      )}
    </div>
  )
}

function Rules({ at }: { at: React.RefObject<HTMLDialogElement | null> }) {
  const all = [
    [t`What’s in it`, t`500 USDC, in one Stillmine wallet on Stellar`],
    [t`What you get`, t`Its address and its disabled key`],
    [t`How you win`, t`Move the USDC out. It’s yours, and you don’t have to ask`],
    [t`How long`, t`14 days`],
    [t`What we do`, t`Nothing. We don’t open the wallet until it’s over`],
    [t`Not allowed`, t`Going after people, our servers or anybody else’s wallet`],
  ]
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes it, and so does its own button.
    <dialog
      ref={at}
      className="sheet"
      aria-labelledby="rules"
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
    >
      <div>
        <form method="dialog">
          <h2 id="rules">{t`The rules`}</h2>
          <button type="submit" aria-label={t`Close`}>
            <XClose size={20} />
          </button>
        </form>
        <dl>
          {all.map(([what, says]) => (
            <div key={what}>
              <dt>{what}</dt>
              <dd>{says}</dd>
            </div>
          ))}
        </dl>
        <h3>{t`Why can you publish it?`}</h3>
        <p>
          {t`The old key has zero signing weight. The contract checks a new quantum-safe key for this same address.`}
        </p>
      </div>
    </dialog>
  )
}
