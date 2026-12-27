/** A new wallet nobody gives its first XLM. Its owner sends their own, and then it's finished like any other. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { FINISHES, TIME } from '@stillmine/core/config'
import { showUnits } from '@stillmine/core/money'
import { locale, ltr } from '@stillmine/core/say'
import { FREE } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { useAround } from '../../../data.tsx'
import { FaceId } from '../../../icons.tsx'
import { Button, Spinner } from '../../../parts.tsx'
import { useAroundWallet, useWallet } from '../../bindings.tsx'
import { Code } from '../../code.tsx'
import { Coins } from '../../drawn.tsx'
import { Title } from '../../frame.tsx'
import { usePasskey } from '../../outside.tsx'
import { CopyButton, offline, TextButton, Whole, Wrong } from '../../pieces.tsx'
import { Scene } from '../../scene.tsx'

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
      <Scene state="not-yet" held={<Coins amount={showUnits(came.units, locale())} code="XLM" />}>
        <Title className="sc-title">{t`${xlm(came.units)} arrived`}</Title>
        <p className="sc-say" role="status">
          <Trans>Finish now, and only your passkey can move it.</Trans>
        </p>
        <div className="sc-foot">
          <Wrong>{wrong}</Wrong>
          <Button busy={!!busy} disabled={!online} onClick={() => ask('carry-on', () => wallet.carryOn())}>
            {!busy && <FaceId size={22} />} {t`Finish my wallet`}
          </Button>
        </div>
      </Scene>
    )
  return (
    <Scene state="not-yet" held={came && <Coins amount={showUnits(came.units, locale())} code="XLM" />}>
      <Title className="sc-title">
        {came ? t`Send ${xlm(asks(came.missing))} more` : t`Send ${xlm(asks(FINISHES))} to start`}
      </Title>
      <p className="sc-say" role="status">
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
      <div className="sc-foot">
        <Wrong>{wrong}</Wrong>
        <CopyButton text={address} />
        {came === null && !wrong && (
          <TextButton onClick={() => void wallet.startOver()}>{t`Start again`}</TextButton>
        )}
      </div>
    </Scene>
  )
}
