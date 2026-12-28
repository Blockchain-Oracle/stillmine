/** Before anything happened: the receipts that will be here, dealt like cards. Nothing on them is made up, so they're blank. */
import { USDC } from '@stillmine/core/config'
import { useSaved } from './bindings.tsx'
import { Face } from './face.tsx'
import { Logo } from './pieces.tsx'
import { frame } from './round.ts'

const EDGE = frame(132, 172, 9, 2.2, 15)

export function FirstReceipt() {
  const { owner, name, network } = useSaved()
  return (
    <div className="ac-fan" aria-hidden="true">
      {[
        <Logo key="usdc" id={USDC[network]} code="USDC" />,
        <Face key="me" of={owner} name={name} size={48} />,
        <Logo key="xlm" id="native" code="XLM" />,
      ].map((mark, i) => (
        <span key={['left', 'middle', 'right'][i]} data-at={['left', 'middle', 'right'][i]}>
          <svg width="132" height="172" viewBox="0 0 132 172" aria-hidden="true">
            <path d={EDGE[0]} />
            <path d={EDGE[1]} data-second />
          </svg>
          {mark}
          <i />
          <i />
          <i />
        </span>
      ))}
    </div>
  )
}
