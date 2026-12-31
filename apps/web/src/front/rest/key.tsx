/** Why the old key opens nothing, told as they scroll. */
import { t } from '@lingui/core/macro'
import { unbroken } from '@stillmine/ui/unbroken'
import { Away } from '../away.tsx'
import greyPhone from '../pics/grey-phone.webp'
import greyPhoneDark from '../pics/grey-phone-dark.webp'
import greyPop from '../pics/grey-pop.webp'
import greyPopDark from '../pics/grey-pop-dark.webp'
import greyWeb from '../pics/grey-web.webp'
import greyWebDark from '../pics/grey-web-dark.webp'
import web from '../pics/home-web.webp'
import webDark from '../pics/home-web-dark.webp'
import phone from '../pics/phone-yellow.webp'
import phoneDark from '../pics/phone-yellow-dark.webp'
import pop from '../pics/pop-yellow.webp'
import popDark from '../pics/pop-yellow-dark.webp'
import { address, SWITCHED, useOff } from '../real.ts'
import { Tale } from '../tale.tsx'

const LETTERS = Array.from({ length: 56 }, (_, i) => i)

export function Key() {
  const off = useOff()
  return (
    <Tale
      name={t`Why the key opens nothing`}
      of={{ win: [web, webDark], pop: [pop, popDark], phone: [phone, phoneDark] }}
      before={{
        win: [greyWeb, greyWebDark],
        pop: [greyPop, greyPopDark],
        phone: [greyPhone, greyPhoneDark],
      }}
      shows={t`Stillmine in a browser, as a Chrome extension and on a phone`}
    >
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
        <h2>{unbroken(t`Keep your Stellar address.\nMake it quantum-safe.`)}</h2>
        <p>{t`Your old key is switched off, and a new one takes over. Everybody pays you where they always did.`}</p>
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
    </Tale>
  )
}
