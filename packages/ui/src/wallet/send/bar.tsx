/** The first line of a page about one payment: the way back, what it is, and which network it's on. */
import { t } from '@lingui/core/macro'
import { ArrowLeft } from '../../icons.tsx'
import { useNetwork } from '../bindings.tsx'
import { Title } from '../frame.tsx'

export function Bar({ title, onBack }: { title: string; onBack: () => void }) {
  const network = useNetwork()
  return (
    <header className="sc-top sw-top py-top">
      <button type="button" className="sc-back" aria-label={t`Back`} onClick={onBack}>
        <ArrowLeft size={24} />
      </button>
      <Title className="">{title}</Title>
      {network === 'testnet' && <span>{t`Testnet`}</span>}
    </header>
  )
}
