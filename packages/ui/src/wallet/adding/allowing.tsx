/** A collection can want their yes before anything of it is sent. It's asked for in the drawer over the picture, and Send
    goes on from there. */
import { t } from '@lingui/core/macro'
import type { Collectible } from '@stillmine/core/read/collectibles'
import { short } from '@stillmine/core/words'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { FaceId } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useSaved, useWallet } from '../bindings.tsx'
import { writeWho } from '../draft.ts'
import { Face } from '../face.tsx'
import { useWhileHere } from '../frame.tsx'
import { useAllowed } from '../item-asks.ts'
import { Picture } from '../item-picture.tsx'
import { itemPath, useSorted } from '../items.ts'
import { plain } from '../link.ts'
import { usePasskey } from '../outside.tsx'
import { offline } from '../pieces-more.tsx'
import { onlyA } from '../protection/says.ts'
import type { Shown } from '../sheet.tsx'
import type { Ends } from '../swap/crossing.tsx'
import { Foot, Line, Lines } from '../swap/deal.tsx'
import { View } from '../swap/going.tsx'
import { Going, useDeep } from './going.tsx'

/** The page it stands over is the first part of it. */
export const ALLOWING = /^(\/item\/([^/]+)\/([^/]+))\/allow$/

export function useAllowing(at: string, onClose: () => void): Shown | undefined {
  const [, page, collection = '', number = ''] = ALLOWING.exec(at) ?? []
  const here = !!page
  const { id, network, owner } = useSaved()
  const { change } = useWallet()
  const [, go] = useLocation()
  const client = useQueryClient()
  const { data, isError, stranger } = useSorted()
  const i = data?.items.find((x) => x.collection === collection && x.number === plain(number))
  const ours =
    !!change &&
    onlyA('collection', change) &&
    change.want.kind === 'collection' &&
    (!here || change.want.collection === collection)
  const deep = useDeep(here, change, ours)
  const { data: gives } = useAllowed(here ? i : undefined)
  const done = here && ours && change.step === 'done'
  // The page under it asks again, so Send is right there however this is closed.
  useEffect(() => {
    if (done) void client.invalidateQueries({ queryKey: [network, owner, 'gives'] })
  }, [done, client, network, owner])
  // Only for one that's theirs and that they chose to keep. A link can name any contract there is.
  const needless = here && !change && (gives || (i ? stranger(i) : !!data || isError))
  useEffect(() => {
    if (needless) onClose()
  })
  if (!here || deep || !i || needless) return undefined
  const send = () => {
    writeWho(id, '', { item: i, amount: '' })
    go('/send', { replace: true, state: { from: itemPath(i) } })
  }
  return {
    ...{ name: t`Turn on sending`, view: 'allow' },
    children:
      ours && change ? (
        <Going {...{ change, onClose }} sides={endsOf(i, owner)}>
          <Button onClick={send}>{t`Send it`}</Button>
        </Going>
      ) : (
        <Before of={i} />
      ),
  }
}

/** From the picture to them: from now on it's really theirs to give. */
const endsOf = (i: Collectible, owner: string): Ends => ({
  from: (
    <span className="cr-picture pc-in">
      <Picture of={i} />
    </span>
  ),
  to: <Face of={owner} size={52} />,
  goes: () => <Face of={i.collection} size={30} />,
})

function Before({ of: i }: { of: Collectible }) {
  const { wallet } = useAroundWallet()
  const { owner } = useSaved()
  const { online } = useAround()
  const { busy, problem, ask } = usePasskey()
  const here = useWhileHere()
  const { collection } = i
  return (
    <View
      sides={endsOf(i, owner)}
      state="ready"
      done={0}
      big={t`Turn on sending?`}
      says={t`This collection needs your yes before you can send. It lasts half a year.`}
    >
      <Lines>
        <Line name={t`Collection`}>
          <span title={collection}>
            {i.from ? `${i.from.slice(0, 40)} · ${short(collection)}` : short(collection)}
          </span>
        </Line>
      </Lines>
      <Foot wrong={online ? problem : offline()}>
        <Button
          busy={!!busy}
          disabled={!online}
          onClick={() => ask('change', () => wallet.change({ kind: 'collection', collection }, here()))}
        >
          {t`Turn on`} {!busy && <FaceId size={20} />}
        </Button>
      </Foot>
    </View>
  )
}
