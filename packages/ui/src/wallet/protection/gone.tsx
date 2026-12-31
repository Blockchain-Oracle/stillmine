/** What's left to do on a device that was cut off. */
import { t } from '@lingui/core/macro'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useToWords } from '../bindings.tsx'
import { TextButton } from '../pieces-more.tsx'

/** This device's key opens nothing anymore. The words do, if they have them. */
export function Gone() {
  const { wallet, extension } = useAroundWallet()
  const toWords = useToWords()
  return (
    <>
      <Button
        onClick={() => {
          if (!extension || extension.place === 'tab') wallet.add()
          toWords()
        }}
      >
        {t`Use my backup words`}
      </Button>
      <TextButton onClick={() => void wallet.forgetWallet()}>{t`Forget it on this device`}</TextButton>
    </>
  )
}
