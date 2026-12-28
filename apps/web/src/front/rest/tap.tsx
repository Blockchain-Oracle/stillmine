/** Tap to pay, on two real phones: what each showed is cut out of a recording of a real payment on Testnet. */
import { t } from '@lingui/core/macro'
import { useEffect, useRef } from 'react'
import { Phone } from '../devices.tsx'
import { Stellar } from '../marks.tsx'
import gets1 from '../pics/gets-1.webp'
import gets2 from '../pics/gets-2.webp'
import gets3 from '../pics/gets-3.webp'
import pays1 from '../pics/pays-1.webp'
import pays2 from '../pics/pays-2.webp'
import pays3 from '../pics/pays-3.webp'
import pays4 from '../pics/pays-4.webp'
import { taps, WAVE } from './tap.ts'

const Shown = ({ all }: { all: string[] }) =>
  all.map((src) => <img key={src} src={src} alt="" loading="lazy" decoding="async" />)

export function Tap() {
  const tap = useRef<HTMLElement>(null)
  useEffect(() => taps(tap.current as HTMLElement), [])
  return (
    <section ref={tap} className="tap" data-place="sky" data-ink="sky">
      <div className="tap-in">
        <div className="tap-says">
          <h2>{t`Tap two phones together to pay.`}</h2>
          <small>{t`Android with Android over NFC, iPhone with iPhone.`}</small>
        </div>
        <div
          className="tap-two"
          role="img"
          aria-label={t`One phone asks for 3 XLM, the other pays with a slide, and both say it arrived.`}
        >
          <svg className="tap-rings" viewBox="0 0 300 300" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <path key={i} className="tap-ring" d={WAVE} />
            ))}
          </svg>
          <Phone>
            <Shown all={[pays1, pays2, pays3, pays4]} />
          </Phone>
          <Phone>
            <Shown all={[gets1, gets2, gets3]} />
          </Phone>
          <span className="tap-coin coin-xlm">
            <Stellar />
          </span>
        </div>
      </div>
    </section>
  )
}
