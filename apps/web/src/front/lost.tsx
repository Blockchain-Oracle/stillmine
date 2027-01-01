/** There's nothing at this address: a 404 whose zero is our mark, under our own header. */
import './front.css'
import '@stillmine/tokens/lost.css'
import { t } from '@lingui/core/macro'
import { InLanguage } from '@stillmine/ui'
import { type CSSProperties, useEffect, useState } from 'react'
import { Link } from 'wouter'
import { wallet } from '../at.ts'
import { Head } from './head.tsx'
import knot from './pics/knot.webp'
import { Strip } from './strip.tsx'

export default function Lost() {
  return (
    <InLanguage>
      <div className="fr" id="top">
        <Strip />
        <Head home />
        <Said />
      </div>
    </InLanguage>
  )
}

function Said() {
  const [turns, setTurns] = useState(0)
  const title = t`There’s nothing at this address`
  useEffect(() => {
    document.title = `${title} · Stillmine`
  }, [title])
  return (
    <main className="lost" data-place="yellow" data-ink="yellow">
      <div className="lost-number" dir="ltr" aria-hidden="true">
        4
        <i>
          <button
            type="button"
            tabIndex={-1}
            style={{ '--turns': turns } as CSSProperties}
            onClick={() => setTurns(turns + 1)}
            onPointerEnter={(e) => e.pointerType === 'mouse' && setTurns(turns + 1)}
          >
            <img src={knot} alt="" draggable={false} />
          </button>
        </i>
        4
      </div>
      <h1>{title}</h1>
      <p>{t`Your wallet and your money are where you left them.`}</p>
      <div className="lost-ways">
        <a href={wallet}>{t`Open wallet`}</a>
        <Link href="/">{t`Go to the start`}</Link>
      </div>
    </main>
  )
}
