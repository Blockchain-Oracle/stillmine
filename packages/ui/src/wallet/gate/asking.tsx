/** One yes we need from the wallet that has their old key: what it's for, said before that wallet opens. */
import { t } from '@lingui/core/macro'
import { TIME } from '@stillmine/core/config'
import type { Asks } from '@stillmine/core/wallet'
import type { ReactNode } from 'react'
import { Button, ButtonLink } from '../../parts.tsx'
import { useAroundWallet, useNetwork, useWaited } from '../bindings.tsx'
import { TheirLogo, troubleWith } from '../connect.tsx'
import { inHand } from '../device.ts'
import { TextButton, Wrong } from '../pieces-more.tsx'
import { type Doing, Figure } from './figure.tsx'
import { Gate } from './gate.tsx'

/** Their wallet shows a fee on each. Only the tidying is really paid by the address. */
const saysOf = ({ why, by: { name } }: Asks): [string, string] => {
  switch (why) {
    case 'clean':
      return [
        t`Put your address in order`,
        t`This cancels old offers and picks up money that waits for you. It costs a tiny part of an XLM.`,
      ]
    case 'end':
      return [
        t`End an old permission`,
        t`Somebody can still take a coin of yours. After this they can’t. It costs a tiny part of an XLM.`,
      ]
    case 'allow':
      return [
        t`Let your new key look after this address`,
        t`${name} may show a fee. We pay it. Your old key still works after this.`,
      ]
    case 'off':
      return [
        t`Switch your old key off`,
        t`${name} may warn you that this turns a key off. That’s what you’re doing. We pay the fee.`,
      ]
    case 'undo':
      return [t`Take our permission back`, t`Then your address is as it was. It costs a tiny part of an XLM.`]
  }
}

/** It asks for the next one by itself, so nobody has to go back and forth. */
const follows = ({ by, nth, of }: Asks) =>
  !by.phone || nth === of
    ? undefined
    : inHand()
      ? t`Stay in ${by.name} until the last one.`
      : t`The next follows on your phone.`

export function Asking({
  asks,
  of,
  doing,
  under,
}: {
  asks: Asks
  of?: string | undefined
  doing: Doing
  under: ReactNode
}) {
  const { wallet } = useAroundWallet()
  const network = useNetwork()
  const { by, nth, of: all, open, trouble } = asks
  const [title, more] = saysOf(asks)
  const next = follows(asks)
  const late = useWaited(TIME.slow)
  const again = () => void wallet.answer(true)
  const link = by.phone && inHand() && by.link
  // On a phone our server has asked already. What's left is to look at that phone.
  const waits = by.phone ? !trouble : open
  return (
    <Gate
      of={of}
      art={<Figure of={of} doing={doing} badge={<TheirLogo of={by} />} />}
      under={under}
      step={`${asks.why} ${nth}`}
      parts={{ of: all, at: nth - 1 }}
      title={title}
      says={next ? `${more} ${next}` : more}
      acts={
        <>
          <Wrong>{trouble && troubleWith(trouble, by.name, network)}</Wrong>
          {link ? (
            <ButtonLink href={link} {...(trouble && { onClick: again })}>
              {t`Open ${by.name}`}
            </ButtonLink>
          ) : (
            <Button busy={waits} onClick={by.phone ? again : () => void wallet.answer()}>
              {waits ? t`Say yes in ${by.name}` : by.phone ? t`Ask ${by.name} again` : t`Open ${by.name}`}
            </Button>
          )}
          <div className="gt-pair">
            {late && waits && <TextButton onClick={again}>{t`Ask ${by.name} again`}</TextButton>}
            {(by.phone || !open) && (
              <TextButton onClick={() => wallet.stopAsking()}>{t`Stop here`}</TextButton>
            )}
          </div>
        </>
      }
    />
  )
}
