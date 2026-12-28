/** The $500 bounty: a published key, a balance, and two weeks. Its key is as large as the page, and it's the clock. */
import { t } from '@lingui/core/macro'
import { NETWORKS } from '@stillmine/core/config'
import { XClose } from '@stillmine/ui/icons'
import { clamp } from '@stillmine/ui/wires'
import { useEffect, useRef, useState } from 'react'
import { Away } from '../away.tsx'
import { left, two, useBounty } from '../bounty.ts'
import { Letters } from '../letters.tsx'
import { follows, still } from '../moves.ts'

/** It comes as large as a card, and fills the page when it's here. */
function spreads(dare: HTMLElement, poster: HTMLElement) {
  const moves = () => {
    const p = still() ? 1 : clamp((innerHeight - dare.getBoundingClientRect().top) / (innerHeight * 0.92))
    const e = 1 - (1 - p) ** 2
    poster.style.transform = p >= 1 ? 'none' : `scale(${0.6 + 0.4 * e})`
    poster.style.borderRadius = `${64 * (1 - e)}px`
  }
  return follows({ fits: moves, moves }, [dare])
}

export function Dare() {
  const [it, now] = useBounty()
  const [dare, poster, rules] = [
    useRef<HTMLElement>(null),
    useRef<HTMLDivElement>(null),
    useRef<HTMLDialogElement>(null),
  ]
  useEffect(() => spreads(dare.current as HTMLElement, poster.current as HTMLElement), [dare, poster])
  const title = {
    soon: t`Soon: our secret key,\nand $500 behind it.`,
    open: t`Here’s our secret key.\nTake the $500.`,
    held: t`14 days with our key.\nThe $500 never moved.`,
    moved: t`Somebody moved it.\nThe $500 is theirs.`,
  }[it.is]
  const [d, h, m, s] = left(it, now)
  const parts: [string, string][] = [
    [String(d), t({ message: 'days', comment: 'Under the number in a countdown' })],
    [two(h), t({ message: 'hours', comment: 'Under the number in a countdown' })],
    [two(m), t({ message: 'min', comment: 'Short for minutes, under the number in a countdown' })],
    [two(s), t({ message: 'sec', comment: 'Short for seconds, under the number in a countdown' })],
  ]
  return (
    <section ref={dare} className="dare" id="bounty" data-place="bounty">
      <div ref={poster} className="poster">
        <div className="po-top">
          <div>
            <h2>{title}</h2>
            {it.is === 'moved' && <p>{t`We’re finding out how, and we’ll write it down here.`}</p>}
          </div>
          <b>{it.holds === undefined ? '$500' : `$${it.holds.toFixed(2)}`}</b>
        </div>
        <div className="po-key" dir="ltr" aria-hidden="true">
          {[0, 1].map((w) => (
            <ol key={w} className="po-week">
              {[0, 1, 2, 3, 4, 5, 6].map((day) => (
                <li key={day}>
                  {!w && !day && (
                    <i>{t({ message: 'Day', comment: 'Before the number of a day: Day 1' })} </i>
                  )}
                  {w * 7 + day + 1}
                </li>
              ))}
            </ol>
          ))}
          <Letters it={it} now={now} />
        </div>
        <div className="po-end">
          <div className="po-time">
            {it.is === 'open' &&
              parts.map(([n, says]) => (
                <span key={says}>
                  <b>{n}</b>
                  {says}
                </span>
              ))}
          </div>
          <div className="po-acts">
            {it.is === 'open' && it.key && <Copies text={it.key} />}
            {it.address && (
              <Away to={`${NETWORKS.mainnet.explorer}/account/${it.address}`}>{t`Check it on Stellar`}</Away>
            )}
            <button type="button" className="fr-btn" data-dim onClick={() => rules.current?.showModal()}>
              {t`The rules`}
            </button>
          </div>
        </div>
      </div>
      <Rules at={rules} />
    </section>
  )
}

function Copies({ text }: { text: string }) {
  const [done, setDone] = useState(false)
  const copy = async () => {
    await navigator.clipboard.writeText(text)
    setDone(true)
    setTimeout(() => setDone(false), 1600)
  }
  return (
    <button type="button" className="fr-btn" data-lit onClick={() => void copy().catch(() => undefined)}>
      {done ? t`Copied` : t`Copy the key`}
    </button>
  )
}

function Rules({ at }: { at: React.RefObject<HTMLDialogElement | null> }) {
  const all = [
    [t`What’s in it`, t`500 USDC, in one Stillmine wallet on Stellar`],
    [t`What you get`, t`Its address and its secret key`],
    [t`How you win`, t`Move the USDC out. It’s yours, and you don’t have to ask`],
    [t`How long`, t`14 days. A letter goes out every six hours`],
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
          {t`On an ordinary Stellar address, this key moves the money. It’s the one a quantum computer would look for. On ours it’s switched off, and a quantum-safe key does the work.`}
        </p>
      </div>
    </dialog>
  )
}
