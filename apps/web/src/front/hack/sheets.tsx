/** What's one press away, so the page stays one screen: why the key can be public, and the rules. */
import { t } from '@lingui/core/macro'
import { XClose } from '@stillmine/ui/icons'
import type { ReactNode, RefObject } from 'react'

type At = RefObject<HTMLDialogElement | null>

function Sheet({ at, id, title, children }: { at: At; id: string; title: string; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes it, and so does its own button.
    <dialog
      ref={at}
      className="sheet"
      aria-labelledby={id}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
    >
      <div>
        <form method="dialog">
          <h2 id={id}>{title}</h2>
          <button type="submit" aria-label={t`Close`}>
            <XClose size={20} />
          </button>
        </form>
        {children}
      </div>
    </dialog>
  )
}

export const Why = ({ at }: { at: At }) => (
  <Sheet at={at} id="why" title={t`Why can you publish the key?`}>
    <p>
      {t`On an ordinary Stellar address, the secret key moves all the money. On this one it’s switched off. A contract moves the money, and only for a new, quantum-safe key.`}
    </p>
    <h3>{t`How can I check?`}</h3>
    <p>
      {t`When the bounty opens, follow the address link to see the USDC balance and check that the old key has a weight of zero on Stellar.`}
    </p>
  </Sheet>
)

export function Rules({ at, network }: { at: At; network: string }) {
  const all = [
    [t`What’s in it`, t`500 USDC, in one Stillmine wallet on Stellar ${network}`],
    [t`How you win`, t`Move the USDC out. It’s yours, and you don’t have to ask`],
    [t`How long`, t`14 days`],
    [t`What we do`, t`Nothing. We don’t open the wallet until it’s over`],
    [t`Not allowed`, t`Going after people, our servers or anybody else’s wallet`],
    [t`Look out`, t`Never send anything to this address. Nobody from us will ask you to`],
  ]
  return (
    <Sheet at={at} id="rules" title={t`The rules`}>
      <dl>
        {all.map(([what, says]) => (
          <div key={what}>
            <dt>{what}</dt>
            <dd>{says}</dd>
          </div>
        ))}
      </dl>
    </Sheet>
  )
}
