/** The rest of the wallet, one screen after another. */
import { t } from '@lingui/core/macro'
import { ArrowRight } from '@stillmine/ui/icons/more'
import { type ReactNode, useRef } from 'react'
import { Browser, Phone, Popup } from '../devices.tsx'
import { still, turned } from '../moves.ts'
import type { Pics } from '../pic.tsx'

/** Every picture is there in the light and in the dark, under the same name. */
const files = import.meta.glob<string>(
  '../pics/{explore,coin,person,link,bridge,metamask,sites,receipt,find,arabic,euro,item,memo,words}-*.webp',
  { eager: true, import: 'default' },
)
const both = (name: string): Pics => [
  files[`../pics/${name}.webp`] as string,
  files[`../pics/${name}-dark.webp`] as string,
]

const shown = (): [name: string, says: string][] => [
  ['explore-phone', t`What moved today`],
  ['coin-web', t`Every coin up close`],
  ['person-pop', t`People`],
  ['link-phone', t`Money by link`],
  ['bridge-web', t`USDC from other chains`],
  ['metamask-phone', t`Connect MetaMask`],
  ['sites-pop', t`Stellar dApps`],
  ['receipt-phone', t`Receipts`],
  ['find-web', t`Type it: “20 USDC to Ada”`],
  ['arabic-phone', t`Six languages`],
  ['euro-phone', t`Your own currency`],
  ['item-phone', t`Collectibles`],
  ['memo-phone', t`No lost memos`],
  ['words-phone', t`Backup words`],
]

export function Rail() {
  const rail = useRef<HTMLUListElement>(null)
  const goes = (way: 1 | -1) => {
    const el = rail.current as HTMLUListElement
    const left = el.clientWidth * 0.72 * way * (turned() ? -1 : 1)
    el.scrollBy({ left, behavior: still() ? 'instant' : 'smooth' })
  }
  return (
    <section className="more" data-place="yellow">
      <div className="more-top">
        <h2>{t`And everything else you’d expect.`}</h2>
        <span>
          <button type="button" onClick={() => goes(-1)} aria-label={t`Back`}>
            <ArrowRight size={22} />
          </button>
          <button type="button" onClick={() => goes(1)} aria-label={t`Next`}>
            <ArrowRight size={22} />
          </button>
        </span>
      </div>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: somebody without a mouse has to be able to move along it. */}
      <ul ref={rail} className="rail" tabIndex={0} aria-label={t`More of the wallet`}>
        {shown().map(([name, says]) => {
          const kind = name.split('-')[1] as keyof typeof IN
          return (
            <li key={name} data-kind={kind}>
              <div className="trio">{IN[kind](both(name))}</div>
              <b>{says}</b>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
const IN = {
  web: (of: Pics): ReactNode => <Browser of={of} />,
  pop: (of: Pics): ReactNode => <Popup of={of} />,
  phone: (of: Pics): ReactNode => <Phone of={of} />,
}
