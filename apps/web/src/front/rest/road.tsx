/** The everyday wallet: one coin travels through three of its real screens. */
import { t } from '@lingui/core/macro'
import usdc from '@stillmine/ui/logos/usdc.svg'
import { type ReactNode, useEffect, useRef } from 'react'
import { Browser, Phone, Popup } from '../devices.tsx'
import { Stellar } from '../marks.tsx'
import earnPhone from '../pics/earn-phone.webp'
import earnPhoneDark from '../pics/earn-phone-dark.webp'
import earnPop from '../pics/earn-pop.webp'
import earnPopDark from '../pics/earn-pop-dark.webp'
import earnWeb from '../pics/earn-web.webp'
import earnWebDark from '../pics/earn-web-dark.webp'
import paidPhone from '../pics/paid-phone.webp'
import paidPhoneDark from '../pics/paid-phone-dark.webp'
import payPop from '../pics/pay-pop.webp'
import payPopDark from '../pics/pay-pop-dark.webp'
import payWeb from '../pics/pay-web.webp'
import payWebDark from '../pics/pay-web-dark.webp'
import swapPhone from '../pics/swap-phone.webp'
import swapPhoneDark from '../pics/swap-phone-dark.webp'
import swapPop from '../pics/swap-pop.webp'
import swapPopDark from '../pics/swap-pop-dark.webp'
import swapWeb from '../pics/swap-web.webp'
import swapWebDark from '../pics/swap-web-dark.webp'
import { rides } from './road.ts'

/** Ahead of the coin the line is white. Behind it, it has the colour each page of the wallet has. */
const BEHIND = ['#ffd81f', '#ffd81f', '#17160f', '#17160f', '#ffd81f', '#ffd81f']

export function Road() {
  const road = useRef<HTMLElement>(null)
  useEffect(() => rides(road.current as HTMLElement), [])
  return (
    <section ref={road} className="road" aria-label={t`What you can do`}>
      <svg className="way" aria-hidden="true">
        <defs>
          <linearGradient id="behind" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="1">
            {BEHIND.map((c, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: always the same six, and two of a colour.
              <stop key={i} stopColor={c} />
            ))}
          </linearGradient>
        </defs>
        <path className="way-all" />
        <path className="way-gone" stroke="url(#behind)" />
      </svg>
      <span className="coin" aria-hidden="true">
        <img src={usdc} alt="" />
        <span className="coin-xlm">
          <Stellar />
        </span>
      </span>
      <Pan
        ink="plum"
        says={t`Pay anyone, and get paid.`}
        shows={t`On the phone, a code to get paid with. In the browser, 20 USDC about to be paid to Ada. In the extension, its receipt.`}
      >
        <Browser of={[payWeb, payWebDark]} />
        <Popup of={[payPop, payPopDark]} />
        <Phone of={[paidPhone, paidPhoneDark]} front />
      </Pan>
      <Pan
        ink="apricot"
        says={t`Swap one coin for another.`}
        shows={t`In the extension, a swap of 500 XLM to USDC, ready to slide. In the browser, the same swap being written. On the phone, the finished one.`}
      >
        <Browser of={[swapWeb, swapWebDark]} />
        <Popup of={[swapPop, swapPopDark]} front />
        <Phone of={[swapPhone, swapPhoneDark]} />
      </Pan>
      <Pan
        ink="teal"
        says={t`Earn on what you keep.`}
        shows={t`In the browser, 100 USDC lent and 60 USDC borrowed. In the extension, 50 USDC about to be lent. On the phone, what it has earned.`}
      >
        <Browser of={[earnWeb, earnWebDark]} front />
        <Popup of={[earnPop, earnPopDark]} />
        <Phone of={[earnPhone, earnPhoneDark]} />
      </Pan>
    </section>
  )
}

const Pan = (p: { ink: string; says: string; shows: string; children: ReactNode }) => (
  <div className="pan" data-ink={p.ink} data-place={p.ink}>
    <div className="pan-in">
      <h2>{p.says}</h2>
      <div className="trio" role="img" aria-label={p.shows}>
        {p.children}
      </div>
    </div>
  </div>
)
