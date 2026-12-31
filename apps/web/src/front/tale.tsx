/** Why the key opens nothing, told as they scroll. */
import { t } from '@lingui/core/macro'
import { unbroken } from '@stillmine/ui/unbroken'
import { useEffect, useRef } from 'react'
import { Away } from './away.tsx'
import { Browser, Phone, Popup } from './devices.tsx'
import greyPhone from './pics/grey-phone.webp'
import greyPhoneDark from './pics/grey-phone-dark.webp'
import greyPop from './pics/grey-pop.webp'
import greyPopDark from './pics/grey-pop-dark.webp'
import greyWeb from './pics/grey-web.webp'
import greyWebDark from './pics/grey-web-dark.webp'
import web from './pics/home-web.webp'
import webDark from './pics/home-web-dark.webp'
import phone from './pics/phone-yellow.webp'
import phoneDark from './pics/phone-yellow-dark.webp'
import pop from './pics/pop-yellow.webp'
import popDark from './pics/pop-yellow-dark.webp'
import { address, SWITCHED, useOff } from './real.ts'
import { Extension, Start } from './start.tsx'
import { tells } from './story.ts'

const LETTERS = Array.from({ length: 56 }, (_, i) => i)

export function Tale() {
  const tale = useRef<HTMLElement>(null)
  useEffect(() => tells(tale.current as HTMLElement), [])
  const off = useOff()
  return (
    <section ref={tale} className="tale" data-place="yellow" aria-label={t`Why the key opens nothing`}>
      <div className="stage" data-ink="yellow">
        <svg className="wires" aria-hidden="true">
          <path className="w-b" />
          <path className="w-a" />
          <path className="w-o" />
        </svg>
        {/* They stand together inside the lock, and drift apart when it lets go. */}
        <div
          className="trio"
          role="img"
          aria-label={t`Stillmine in a browser, as a Chrome extension and on a phone`}
        >
          <Browser of={[web, webDark]} before={[greyWeb, greyWebDark]} now />
          <Popup of={[pop, popDark]} before={[greyPop, greyPopDark]} now />
          <Phone of={[phone, phoneDark]} before={[greyPhone, greyPhoneDark]} now />
        </div>
        <div className="card" dir="ltr" aria-hidden="true">
          <div className="side front">
            {LETTERS.map((i) => (
              <i key={i} />
            ))}
          </div>
          <div className="side back">
            {LETTERS.map((i) => (
              <i key={i}>{address[i]}</i>
            ))}
          </div>
        </div>
        <p className="card-note">
          <span>{t`An example key`}</span>
          <span>{off ? t`A real address. Its old key is off right now.` : t`A real address`}</span>
        </p>

        <div className="says" data-first>
          <h1>{unbroken(t`Keep your Stellar address.\nMake it quantum-safe.`)}</h1>
          <p>{t`Then do everything with it: pay, swap, earn, borrow, call Bitcoin Up or Down, go long or short, and copy the people who win.`}</p>
          <div className="acts">
            <Start />
            <Extension />
          </div>
          <small>{t`Gas is on us. Always.`}</small>
        </div>
        <div className="says">
          <h2>{t`Every wallet has a secret key.`}</h2>
        </div>
        <div className="says">
          <h2>{t`One day, a quantum computer could work it out.`}</h2>
        </div>
        <div className="says">
          <h2>{t`With Stillmine, it opens nothing.`}</h2>
        </div>
        <div className="says">
          <h2>{t`And you keep your address.`}</h2>
          <Away to={SWITCHED}>{t`Stellar’s plan for 2027, working today`}</Away>
        </div>
      </div>
    </section>
  )
}
