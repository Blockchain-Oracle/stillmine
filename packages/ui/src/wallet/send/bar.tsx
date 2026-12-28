/** The first line of a page: the way back, what it is, and which network it's on. One that was asked for has no way back. */
import { t } from '@lingui/core/macro'
import { ArrowLeft } from '../../icons.tsx'
import { Back } from '../back.tsx'
import { useNetwork } from '../bindings.tsx'
import { Title } from '../frame.tsx'

export function Bar({ title, onBack }: { title: string; onBack?: (() => void) | undefined }) {
  const network = useNetwork()
  return (
    <header className="sc-top sw-top py-top">
      {onBack ? <Back onBack={onBack} /> : <i />}
      <Title className="">{title}</Title>
      {network === 'testnet' && <span>{t`Testnet`}</span>}
    </header>
  )
}

/** The same on a computer, under the row of places. It has no name for these pages, so the way back stands by theirs. */
export function Head({ title, onBack }: { title: string; onBack: () => void }) {
  const network = useNetwork()
  return (
    <div className="sw-title">
      <button type="button" className="sc-back" aria-label={t`Back`} onClick={onBack}>
        <ArrowLeft size={24} />
      </button>
      <Title className="">{title}</Title>
      {network === 'testnet' && <span>{t`Testnet`}</span>}
    </div>
  )
}
