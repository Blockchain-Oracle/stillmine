/** A new wallet nobody gives its first XLM. Its owner sends their own, and then it's finished like any other. */
import { t } from '@lingui/core/macro'
import { FINISHES, TIME } from '@stillmine/core/config'
import { showUnits } from '@stillmine/core/money'
import { locale, ltr } from '@stillmine/core/say'
import { FREE } from '@stillmine/core/words/more'
import { useQuery } from '@tanstack/react-query'
import { useAround } from '../../data.tsx'
import { FaceId } from '../../icons.tsx'
import { Button, Spinner } from '../../parts.tsx'
import { useAroundWallet, useWallet } from '../bindings.tsx'
import { Code } from '../code.tsx'
import { usePasskey } from '../outside.tsx'
import { CopyButton, offline, TextButton, Whole, Wrong } from '../pieces-more.tsx'
import { Figure } from './figure.tsx'
import { Gate } from './gate.tsx'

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
      <Gate
        step="came"
        of={address}
        // Its address is there. What's left is to make it theirs alone.
        art={<Figure of={address} doing={{ at: 1, of: 2, ms: 0, still: true }} />}
        title={t`${xlm(came.units)} arrived`}
        says={t`Finish now, and only your passkey can move it.`}
        acts={
          <>
            <Wrong>{wrong}</Wrong>
            <Button busy={!!busy} disabled={!online} onClick={() => ask('carry-on', () => wallet.carryOn())}>
              {!busy && <FaceId size={22} />} {t`Finish my wallet`}
            </Button>
          </>
        }
      />
    )
  return (
    <Gate
      step="send"
      of={address}
      art={
        <div className="gt-code">
          <Code text={address} name={t`Code for your new address`} />
        </div>
      }
      under={
        <span className="gt-whole">
          <Whole of={address} />
        </span>
      }
      title={came ? t`Send ${xlm(asks(came.missing))} more` : t`Send ${xlm(asks(FINISHES))} to start`}
      says={
        came
          ? t`${xlm(came.units)} arrived. It all stays yours.`
          : `${FREE[why?.detail === 'none-today' ? 'today' : 'ever']} ${t`What you send stays yours.`}`
      }
      acts={
        <>
          {wrong ? (
            <Wrong>{wrong}</Wrong>
          ) : (
            <p role="status" className="gt-waits">
              <Spinner size={16} /> {t`Waiting for your XLM`}
            </p>
          )}
          <CopyButton text={address} />
          {came === null && !wrong && (
            <TextButton onClick={() => void wallet.startOver()}>{t`Start again`}</TextButton>
          )}
        </>
      }
    />
  )
}
