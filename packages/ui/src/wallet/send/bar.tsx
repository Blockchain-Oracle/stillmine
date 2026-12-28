/** The first line of a page: the way back, what it is, and which network it's on. One that was asked for has no way back. */
import { t } from '@lingui/core/macro'
import { ArrowLeft } from '../../icons.tsx'
import { useNetwork } from '../bindings.tsx'
import { Title } from '../frame.tsx'

export function Bar({ title, onBack }: { title: string; onBack?: (() => void) | undefined }) {
  const network = useNetwork()
  return (
    <header className="sc-top sw-top py-top">
      {onBack ? (
        <button type="button" className="sc-back" aria-label={t`Back`} onClick={onBack}>
          <ArrowLeft size={24} />
        </button>
      ) : (
        <i />
      )}
      <Title className="">{title}</Title>
      {network === 'testnet' && <span>{t`Testnet`}</span>}
    </header>
  )
}
