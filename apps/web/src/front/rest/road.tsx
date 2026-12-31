/** One coin travels through real pages of the wallet, three at a time. */
import { t } from '@lingui/core/macro'
import usdc from '@stillmine/ui/logos/usdc.svg'
import { type ReactNode, useEffect, useRef } from 'react'
import { Browser, Phone, Popup } from '../devices.tsx'
import { Stellar } from '../marks.tsx'
import type { Pics } from '../pic.tsx'
import { rides, type Way } from './road.ts'

/** Every picture is there in the light and in the dark, under the same name. */
const files = import.meta.glob<string>('../pics/{pay,paid,swap,earn,long,round,live,copy}-*.webp', {
  eager: true,
  import: 'default',
})
const both = (name: string): Pics => [
  files[`../pics/${name}.webp`] as string,
  files[`../pics/${name}-dark.webp`] as string,
]

/** Ahead of the coin the line is white. Behind it, it has the colour each page of the wallet has. */
function Road({
  id,
  name,
  behind,
  children,
}: {
  id: string
  name: string
  behind: string[]
  children: ReactNode
}) {
  const road = useRef<HTMLElement>(null)
  useEffect(() => rides(road.current as HTMLElement), [])
  return (
    <section ref={road} className="road" aria-label={name}>
      <svg className="way" aria-hidden="true">
        <defs>
          <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="1">
            {behind
              .flatMap((c) => [c, c])
              .map((c, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: always the same ones, and two of a colour.
                <stop key={i} stopColor={c} />
              ))}
          </linearGradient>
        </defs>
        <path className="way-all" />
        <path className="way-gone" stroke={`url(#${id})`} />
      </svg>
      <span className="coin" aria-hidden="true">
        <img src={usdc} alt="" />
        <span className="coin-xlm">
          <Stellar />
        </span>
      </span>
      {children}
    </section>
  )
}
const [YELLOW, DARK] = ['#ffd81f', '#17160f']

/** What we found in no other Stellar wallet. */
export const Only = () => (
  <Road id="only" name={t`What no other Stellar wallet does`} behind={[YELLOW, DARK, YELLOW]}>
    <Pan
      ink="cobalt"
      way="long"
      back
      says={t`Go long or short, up to 10×.`}
      shows={t`On the phone, a long on Bitcoin that’s open, with what it’s worth now. In the browser, the same one beside its graph. In the extension, one about to be opened.`}
    >
      <Browser of={both('long-web')} />
      <Popup of={both('long-pop')} />
      <Phone of={both('long-phone')} front />
    </Pan>
    <Pan
      ink="yellow"
      way="round"
      says={t`Bitcoin up or down, in five minutes.`}
      shows={t`In the browser, the next round on Bitcoin and what a bet of $5 would pay. On the phone, a round that’s running. In the extension, one that was won.`}
    >
      <Browser of={both('round-web')} front />
      <Popup of={both('round-pop')} />
      <Phone of={both('round-phone')} />
    </Pan>
    <Pan
      ink="indigo"
      way="copy"
      back
      says={t`See what others trade, and copy it.`}
      shows={t`In the extension, a trade of nilo’s about to be copied with $10. In the browser, what people on Stellar bought and sold in the last hour. On the phone, the page of somebody who shows their trades.`}
    >
      <Browser of={both('live-web')} />
      <Popup of={both('copy-pop')} front />
      <Phone of={both('copy-phone')} />
    </Pan>
  </Road>
)

/** And what they're used to. */
export const Usual = () => (
  <Road id="usual" name={t`What you can do`} behind={[YELLOW, DARK, YELLOW]}>
    <Pan
      ink="plum"
      way="pay"
      says={t`Pay anyone, and get paid.`}
      shows={t`On the phone, a code to get paid with. In the browser, 20 USDC about to be paid to Ada. In the extension, its receipt.`}
    >
      <Browser of={both('pay-web')} />
      <Popup of={both('pay-pop')} />
      <Phone of={both('paid-phone')} front />
    </Pan>
    <Pan
      ink="apricot"
      way="swap"
      back
      says={t`Swap one coin for another.`}
      shows={t`In the extension, a swap of 500 XLM to USDC, ready to slide. In the browser, the same swap being written. On the phone, the finished one.`}
    >
      <Browser of={both('swap-web')} />
      <Popup of={both('swap-pop')} front />
      <Phone of={both('swap-phone')} />
    </Pan>
    <Pan
      ink="teal"
      way="earn"
      says={t`Earn on what you keep.`}
      shows={t`In the browser, what your dollars could bring in a year, one place beside the other. In the extension, $100 about to be put in at Blend. On the phone, Blend’s own page.`}
    >
      <Browser of={both('earn-web')} front />
      <Popup of={both('earn-pop')} />
      <Phone of={both('earn-phone')} />
    </Pan>
  </Road>
)

/** `back`: its pictures stand before its words. The line in `road.ts` is drawn for that side. */
const Pan = (p: {
  ink: string
  way: Way
  back?: boolean
  says: string
  shows: string
  children: ReactNode
}) => (
  <div className="pan" data-ink={p.ink} data-place={p.ink} data-way={p.way} data-back={p.back}>
    <div className="pan-in">
      <h2>{p.says}</h2>
      <div className="trio" role="img" aria-label={p.shows}>
        {p.children}
      </div>
    </div>
  </div>
)
