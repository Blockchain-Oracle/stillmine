/**
 * The demo: our video, played here, then the three things it shows first, to try, and then what we did with them on
 * Stellar.
 */
import './demo.css'
import { useLingui } from '@lingui/react/macro'
import { EXPLORER, SOURCE, VIDEO } from '@stillmine/core/config/links'
import { LinkExternal } from '@stillmine/ui/icons/few'
import { useEffect, useState } from 'react'
import { wallet } from '../../at.ts'
import { Away } from '../away.tsx'
import { Pic, type Pics } from '../pic.tsx'
import copy from '../pics/copy-phone.webp'
import copyDark from '../pics/copy-phone-dark.webp'
import still from '../pics/film.webp'
import long from '../pics/long-phone.webp'
import longDark from '../pics/long-phone-dark.webp'
import round from '../pics/round-phone.webp'
import roundDark from '../pics/round-phone-dark.webp'
import { End } from './end.tsx'
import { type Ran, useTape } from './tape.tsx'

export default function Demo() {
  const { t } = useLingui()
  const title = t`Watch it in one minute.`
  useEffect(() => {
    const before = document.title
    document.title = `${t({ message: 'Demo', comment: 'The page with our video' })} · Stillmine`
    return () => {
      document.title = before
    }
  }, [t])
  return (
    <main>
      <section className="dm" data-place="yellow" data-ink="yellow">
        <div className="dm-in">
          <h1>{title}</h1>
          <Film title={title} />
        </div>
      </section>
      <Try />
      <Receipts />
      <End />
    </main>
  )
}

/** Through YouTube's player that keeps nothing before somebody presses play. Each part of it can be gone to. */
function Film({ title }: { title: string }) {
  const { t } = useLingui()
  const [at, setAt] = useState<number>()
  const parts: [number, string][] = [
    [0, t`Perps up to 10×`],
    [15, t`Prediction markets`],
    [25, t`Copy a trade`],
    [31, t`Swap and borrow`],
    [39, t`Quantum-safe`],
    [52, t`Gas is on us`],
  ]
  return (
    <div className="dm-film">
      <div className="dm-play">
        {/* The player shows this same picture once it has come. */}
        <img src={still} alt="" />
        <iframe
          key={at ?? 'top'}
          src={`${VIDEO.plays}?rel=0${at === undefined ? '' : `&start=${at}&autoplay=1`}`}
          title={title}
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
      <nav aria-label={t`Chapters`}>
        {parts.map(([from, name]) => (
          <button
            key={from}
            type="button"
            aria-current={from === at || undefined}
            onClick={() => setAt(from)}
          >
            <time>0:{String(from).padStart(2, '0')}</time>
            {name}
          </button>
        ))}
        <Away to={VIDEO.page}>{t`Watch on YouTube`}</Away>
      </nav>
    </div>
  )
}

/** Each opens in the wallet as it is right now, without a wallet too. */
function Try() {
  const { t } = useLingui()
  const ways: [string, Pics, string][] = [
    ['/perp/XLM', [long, longDark], t`Go long or short, up to 10×.`],
    ['/round/BTC/5', [round, roundDark], t`Bitcoin up or down, in five minutes.`],
    ['/social', [copy, copyDark], t`See what others trade, and copy it.`],
  ]
  return (
    <section className="dm-try" data-place="yellow">
      <h2>{t`Try it yourself.`}</h2>
      <ul>
        {ways.map(([to, pics, says]) => (
          <li key={to}>
            <a href={`${wallet}${to}`}>
              <b>{says}</b>
              <Pic of={pics} />
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Receipts() {
  const { t } = useLingui()
  const tape = useTape()
  const parts: [string, Ran[]][] = [
    [t`Perps`, ['long', 'short']],
    [t`Prediction markets`, ['up', 'won']],
    [t`Quantum-safe`, ['off', 'pay']],
    [t`The everyday wallet`, ['swap', 'lend', 'borrow', 'link']],
  ]
  return (
    <section className="dm-real" data-place="yellow">
      <h2>{t`Don’t trust the video. Check it on Stellar.`}</h2>
      <p>{t`We did all of this on Mainnet on 1 January 2027. Each line opens its transaction.`}</p>
      <div>
        {parts.map(([name, ran]) => (
          <div key={name}>
            <h3>{name}</h3>
            <ul>
              {tape
                .filter(({ is }) => ran.includes(is))
                .map(({ is, hash, picture, bare, what, mark }) => (
                  <li key={is}>
                    <a href={`${EXPLORER.mainnet}/tx/${hash}`} target="_blank" rel="noreferrer">
                      <img src={picture} alt="" width={32} height={32} data-bare={bare} />
                      <span>{what}</span>
                      <b dir="auto">{mark}</b>
                      <LinkExternal size={17} />
                    </a>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>
      <Away to={`${SOURCE}#every-feature-with-its-transaction`}>{t`Every feature with its transaction`}</Away>
    </section>
  )
}
