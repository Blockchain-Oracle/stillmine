/** A new wallet nobody gives its first XLM. Its owner sends their own, and then it's finished like any other. */
import { FINISHES, TIME } from '@stillmine/core/config'
import { showUnits } from '@stillmine/core/money'
import { FREE } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { useAround } from '../data.tsx'
import { ArrowDown, FaceId } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { useAroundWallet, useWallet } from './bindings.tsx'
import { Code } from './code.tsx'
import { Title } from './frame.tsx'
import { Around, Mark, usePasskey } from './outside.tsx'
import { CopyButton, OFFLINE, TextButton, Whole, Wrong } from './pieces.tsx'

const ONE = 10_000_000n
/** What to send: a whole number, and a little over what it needs, because whoever sends it may take a fee from it. */
const asks = (units: bigint) => ((units + ONE - 1n) / ONE) * ONE
const xlm = (units: bigint) => `${showUnits(units, 'en-US')} XLM`

export default function Deposit({ address }: { address: string }) {
  const { wallet } = useAroundWallet()
  const { stopped: why } = useWallet()
  const { busy, problem, ask } = usePasskey()
  const { online } = useAround()
  const { data: came, isError } = useQuery({
    ...{ queryKey: ['deposit', address], queryFn: async () => (await wallet.deposit()) ?? null },
    ...{ refetchInterval: TIME.judge, staleTime: 0, retry: false },
  })
  const wrong = online ? (problem ?? (isError && 'Stellar isn’t answering. We keep looking.')) : OFFLINE

  if (came?.missing === 0n)
    return (
      <Around>
        <Mark>
          <ArrowDown size={26} />
        </Mark>
        <Title className="wl-title !mt-5">{`${xlm(came.units)} arrived`}</Title>
        <p className="wl-say" role="status">
          Finish now, and only your passkey can move it.
        </p>
        <div className="wl-foot">
          <Wrong>{wrong}</Wrong>
          <Button busy={!!busy} disabled={!online} onClick={() => ask('carry-on', () => wallet.carryOn())}>
            Finish my wallet {!busy && <FaceId size={20} />}
          </Button>
        </div>
      </Around>
    )
  return (
    <Around>
      <Title>{came ? `Send ${xlm(asks(came.missing))} more` : `Send ${xlm(asks(FINISHES))} to start`}</Title>
      <p className="wl-say" role="status">
        {came
          ? `${xlm(came.units)} arrived. It all stays yours.`
          : `${FREE[why?.detail === 'none-today' ? 'today' : 'ever']} What you send stays yours.`}
      </p>
      <Code text={address} name="Code for your new address" more={48} />
      <p className="mx-auto max-w-72 text-center">
        <Whole of={address} />
      </p>
      <div className="wl-foot">
        <Wrong>{wrong}</Wrong>
        <CopyButton text={address} />
        {came === null && !wrong && (
          <TextButton onClick={() => void wallet.startOver()}>Start again</TextButton>
        )}
      </div>
    </Around>
  )
}
