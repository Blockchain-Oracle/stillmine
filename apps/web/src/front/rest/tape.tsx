/** What one address did with Stillmine on Mainnet, running past. Each line opens its transaction on Stellar's record. */
import { useLingui } from '@lingui/react/macro'
import { EXPLORER } from '@stillmine/core/config/links'
import aqua from '@stillmine/ui/logos/aqua.svg'
import blend from '@stillmine/ui/logos/blend.png'
import btc from '@stillmine/ui/logos/btc.svg'
import usdc from '@stillmine/ui/logos/usdc.svg'
import xlm from '@stillmine/ui/logos/xlm.svg'
import type { Line, Ran } from '../../../../../proof/tape.ts'

export type { Ran }

/** From the proof, when the page is built (vite.config.ts). */
const tape: Line[] = import.meta.env.VITE_TAPE

/** Each of those transactions, with what we say about it. */
export function useTape() {
  const { t } = useLingui()
  /** Its picture, what we say, and what stands out. */
  const says: Record<Ran, [string, string, string]> = {
    long: [xlm, t`Long $10 of Lumens with $1`, '10×'],
    up: [btc, t`$1 on Bitcoin going up`, t`5 min`],
    off: ['/mark.png', t`Old key switched off`, t`Quantum-safe`],
    short: [xlm, t`Short $20 of Lumens with $10`, '2×'],
    pay: [usdc, t`Paid 1.05 USDC`, t`New key`],
    won: [btc, t`Bitcoin went down, and that bet won`, '+$0.97'],
    lend: [blend, t`Lent 0.5 USDC`, 'Blend'],
    swap: [aqua, t`Swapped 75 XLM for USDC`, 'Aquarius'],
    borrow: [blend, t`Borrowed 1 USDC`, 'Blend'],
    link: [xlm, t`Sent 1 XLM with a link`, t`No address`],
  }
  return tape.map((line) => {
    const [picture, what, mark] = says[line.is]
    return { ...line, picture, bare: picture === xlm || undefined, what, mark }
  })
}

export default function Tape() {
  const lines = useTape()
  // It's there twice, so it can start again without a jump. Only the first is read out and reached by a keyboard.
  return (
    <div>
      {[false, true].map((again) => (
        <ul key={String(again)} aria-hidden={again}>
          {lines.map(({ is, hash, at, picture, bare, what, mark }) => (
            <li key={is}>
              <a
                href={`${EXPLORER.mainnet}/tx/${hash}`}
                target="_blank"
                rel="noreferrer"
                tabIndex={again ? -1 : undefined}
              >
                <time>{at}</time>
                <img src={picture} alt="" width={20} height={20} data-bare={bare} />
                {what}
                <b dir="auto">{mark}</b>
              </a>
            </li>
          ))}
        </ul>
      ))}
    </div>
  )
}
