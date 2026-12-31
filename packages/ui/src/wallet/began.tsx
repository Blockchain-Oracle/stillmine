/** Where the list ends, because there's nothing before it: our two lines run down from the first day into their face. */
import { t } from '@lingui/core/macro'
import { day } from '@stillmine/core/say'
import { LinkExternal } from '../icons.tsx'
import stellar from '../logos/networks/stellar.svg'
import { useSaved } from './bindings.tsx'
import { Face } from './face.tsx'
import { addressOf } from './pieces-more.tsx'
import { twist } from './round.ts'

const DOWN = twist([12, 2], [12, 24], [12, 48], [12, 70], 4)

/** `at`: the first thing that ever happened here. */
export function Began({ at }: { at: number }) {
  const { owner, name, network } = useSaved()
  return (
    <div className="ac-began">
      <svg width="24" height="72" viewBox="0 0 24 72" aria-hidden="true">
        <path d={DOWN[0]} />
        <path d={DOWN[1]} data-second />
      </svg>
      <Face of={owner} name={name} size={56} />
      <h2>{t`It began here`}</h2>
      <p>{day(at)}</p>
      <a className="sw-pill" href={addressOf(network, owner)} target="_blank" rel="noreferrer">
        <img src={stellar} alt="" />
        {t`All of it on Stellar`}
        <LinkExternal size={16} />
      </a>
    </div>
  )
}
