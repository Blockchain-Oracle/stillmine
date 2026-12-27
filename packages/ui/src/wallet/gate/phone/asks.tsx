/** One yes we need from the wallet that has their old key: what it's for, said before that wallet opens. */

import { t } from '@lingui/core/macro'
import { TIME } from '@stillmine/core/config'
import type { Asks } from '@stillmine/core/wallet'
import { Button, ButtonLink } from '../../../parts.tsx'
import { useAroundWallet, useNetwork, useWaited } from '../../bindings.tsx'
import { inHand } from '../../device.ts'
import { Title } from '../../frame.tsx'
import { TextButton, Wrong } from '../../pieces.tsx'
import { Stuck, TheirLogo, troubleWith } from './connect.tsx'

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
      {of > 1 && <p className="sc-count">{by.phone && nth < of ? follows(asks) : t`${nth} of ${of}`}</p>}
      <Title className="sc-title">{title}</Title>
      <p className="sc-say">{more}</p>
      {by.phone ? (
        <OnPhone key={nth} asks={asks} />
      ) : (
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
      )}
    </>
  )
}

/** It asks for the next one by itself, so nobody has to go back and forth. */
const follows = ({ by, nth, of }: Asks) =>
  inHand()
    ? t`${nth} of ${of}. Stay in ${by.name} until the last one.`
    : t`${nth} of ${of}. The next follows on your phone.`

/** Our server has asked it already. What's left is to look at that phone. */
function OnPhone({ asks: { by, trouble } }: { asks: Asks }) {
  const { wallet } = useAroundWallet()
  const network = useNetwork()
  const late = useWaited(TIME.slow)
  const again = () => void wallet.answer(true)
  const link = inHand() && by.link
  return (
    <div className="sc-foot">
      <Wrong>{trouble && troubleWith(trouble, by.name, network)}</Wrong>
      {link ? (
        <ButtonLink href={link} onClick={trouble && again}>
          <TheirLogo of={by} bare /> {t`Open ${by.name}`}
        </ButtonLink>
      ) : (
        <Button busy={!trouble} onClick={again}>
          {trouble ? t`Ask ${by.name} again` : t`Say yes in ${by.name}`}
        </Button>
      )}
      <div className="sc-pairs">
        {late && !trouble && <TextButton onClick={again}>{t`Ask ${by.name} again`}</TextButton>}
        <TextButton onClick={() => wallet.stopAsking()}>{t`Stop here`}</TextButton>
      </div>
    </div>
  )
}
