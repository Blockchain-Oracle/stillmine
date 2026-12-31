/** Taking an empty coin off the address again. What moves on the way is Stellar's deposit for it, back to them. */
import { t } from '@lingui/core/macro'
import { RESERVE } from '@stillmine/core/config'
import { ltr } from '@stillmine/core/say'
import { short } from '@stillmine/core/words'
import { useAround } from '../../data.tsx'
import { FaceId } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useMaker, useSaved } from '../bindings.tsx'
import { Face } from '../face.tsx'
import { useWhileHere } from '../frame.tsx'
import { usePasskey } from '../outside.tsx'
import { codeOf, exact } from '../pieces.tsx'
import { offline } from '../pieces-more.tsx'
import type { Ends } from '../swap/crossing.tsx'
import { Foot, Line, Lines } from '../swap/deal.tsx'
import { View } from '../swap/going.tsx'
import { Coin } from '../swap/note.tsx'

export const useBack = (coin: string): Ends => {
  const { owner, name } = useSaved()
  return {
    from: <Coin of={{ coin, at: 'stellar' }} size={52} />,
    to: <Face of={owner} name={name} size={52} />,
    goes: () => <Coin of={{ coin: 'native', at: 'stellar' }} size={30} />,
  }
}

export function Dropping({ coin }: { coin: string }) {
  const { wallet } = useAroundWallet()
  const { online } = useAround()
  const { busy, problem, ask } = usePasskey()
  const here = useWhileHere()
  const maker = useMaker()
  const code = codeOf(coin)
  const issuer = coin.split(':')[1] ?? ''
  const by = maker({ id: coin, issuer })
  return (
    <View
      sides={useBack(coin)}
      state="ready"
      done={0}
      big={t`Remove ${code}?`}
      says={t`Your address can’t receive ${code} then. You can add it again any time.`}
    >
      <Lines>
        <Line name={t`Made by`}>
          <span title={issuer}>{by === short(issuer) ? by : `${by} · ${short(issuer)}`}</span>
        </Line>
        <Line name={t`Stellar’s deposit`}>{t`${ltr(`${exact(RESERVE.each)} XLM`)}, back to you`}</Line>
      </Lines>
      <Foot wrong={online ? problem : offline()}>
        <Button
          busy={!!busy}
          disabled={!online}
          onClick={() => void ask('change', () => wallet.change({ kind: 'drop', coin }, here()))}
        >
          {t`Remove ${code}`} {!busy && <FaceId size={20} />}
        </Button>
      </Foot>
    </View>
  )
}
