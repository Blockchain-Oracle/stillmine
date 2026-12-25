/** One yes we need from the wallet that has their old key: what it's for, said before that wallet opens. */

import { t } from '@lingui/core/macro'
import type { Asks } from '@stillmine/core/wallet'
import { Button } from '../parts.tsx'
import { useAroundWallet, useNetwork } from './bindings.tsx'
import { Stuck, TheirLogo, troubleWith } from './connect.tsx'
import { Title } from './frame.tsx'
import { TextButton, Wrong } from './pieces.tsx'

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

export function TheyAsk({ asks }: { asks: Asks }) {
  const { wallet } = useAroundWallet()
  const network = useNetwork()
  const { by, nth, of, open, trouble } = asks
  const [title, more] = saysOf(asks)
  return (
    <>
      {of > 1 && <p className="sc-count">{t`${nth} of ${of}`}</p>}
      <Title className="sc-title">{title}</Title>
      <p className="sc-say">{more}</p>
      <div className="sc-foot">
        <Wrong>{trouble && troubleWith(trouble, by.name, network)}</Wrong>
        <Button busy={open} onClick={() => void wallet.answer()}>
          {!open && <TheirLogo of={by} bare />} {open ? t`Say yes in ${by.name}` : t`Open ${by.name}`}
        </Button>
        {open ? (
          <Stuck key={nth} onStop={() => void wallet.answer(true)}>{t`Ask ${by.name} again`}</Stuck>
        ) : (
          <TextButton onClick={() => wallet.stopAsking()}>{t`Stop here`}</TextButton>
        )}
      </div>
    </>
  )
}
