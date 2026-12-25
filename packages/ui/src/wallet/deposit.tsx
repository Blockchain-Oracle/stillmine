/** A new wallet nobody gives its first XLM. Its owner sends their own, and then it's finished like any other. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { FINISHES, TIME } from '@stillmine/core/config'
import { showUnits } from '@stillmine/core/money'
import { locale, ltr } from '@stillmine/core/say'
import { FREE } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { useAround } from '../data.tsx'
import { FaceId } from '../icons.tsx'
import { Button, Spinner } from '../parts.tsx'
import { useAroundWallet, useWallet } from './bindings.tsx'
import { Code } from './code.tsx'
import { Title } from './frame.tsx'
import { Around, usePasskey } from './outside.tsx'
import { CopyButton, offline, TextButton, Whole, Wrong } from './pieces.tsx'
import { Rest } from './rest.tsx'

const ONE = 10_000_000n
/** What to send: a whole number, and a little over what it needs, because whoever sends it may take a fee from it. */
const asks = (units: bigint) => ((units + ONE - 1n) / ONE) * ONE
const xlm = (units: bigint) => ltr(`${showUnits(units, locale())} XLM`)

export default function Deposit({ address }: { address: string }) {
  const { wallet } = useAroundWallet()
  const { stopped: why } = useWallet()
  const { busy, problem, ask } = usePasskey()
  const { online } = useAround()
  const { data: came, isError } = useQuery({
    ...{ queryKey: ['deposit', address], queryFn: async () => (await wallet.deposit()) ?? null },
    ...{ refetchInterval: TIME.judge, staleTime: 0, retry: false },
  })
  const wrong = online ? (problem ?? (isError && t`Stellar isn’t answering. We keep looking.`)) : offline()

  if (came?.missing === 0n)
    return (
      <Around>
        <Rest lands />
        <Title>{t`${xlm(came.units)} arrived`}</Title>
        <p className="wl-say" role="status">
          <Trans>Finish now, and only your passkey can move it.</Trans>
        </p>
        <div className="wl-foot">
          <Wrong>{wrong}</Wrong>
          <Button busy={!!busy} disabled={!online} onClick={() => ask('carry-on', () => wallet.carryOn())}>
            {t`Finish my wallet`} {!busy && <FaceId size={20} />}
          </Button>
        </div>
      </Around>
    )
  return (
    <Around>
      <Title>
        {came ? t`Send ${xlm(asks(came.missing))} more` : t`Send ${xlm(asks(FINISHES))} to start`}
      </Title>
      <p className="wl-say" role="status">
        {came
          ? t`${xlm(came.units)} arrived. It all stays yours.`
          : `${FREE[why?.detail === 'none-today' ? 'today' : 'ever']} ${t`What you send stays yours.`}`}
      </p>
      <Code text={address} name={t`Code for your new address`} more={84} />
      <p className="mx-auto max-w-72 text-center">
        <Whole of={address} />
      </p>
      {!wrong && (
        <p role="status" className="wl-waits">
          <Spinner size={16} /> {t`Waiting for your XLM`}
        </p>
      )}
      <div className="wl-foot">
        <Wrong>{wrong}</Wrong>
        <CopyButton text={address} />
        {came === null && !wrong && (
          <TextButton onClick={() => void wallet.startOver()}>{t`Start again`}</TextButton>
        )}
      </div>
    </Around>
  )
}
