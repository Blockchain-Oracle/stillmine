/**
 * One person, in the drawer over whatever page they were seen on: their face, everything between the two of you, and
 * paying or asking them. Giving them a name happens in the same drawer.
 */
import { t } from '@lingui/core/macro'
import type { Person } from '@stillmine/core/people'
import { useLocation } from 'wouter'
import { Pencil } from '../../icons/bold-more.tsx'
import { ArrowDown, ArrowUp } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useNames, useSaved, useWallet } from '../bindings.tsx'
import { withMemo, writeWho } from '../draft.ts'
import { useOpen } from '../frame.tsx'
import { NOTHING } from '../paid/asked.ts'
import { useStranger } from '../pay/payee.ts'
import { memoSaid } from '../pieces.tsx'
import { Ends } from '../send/ends.tsx'
import { Portrait } from '../send/portrait.tsx'
import type { Shown } from '../sheet.tsx'
import { Foot } from '../swap/deal.tsx'
import { Alike, useAlikeSays } from './alike.tsx'
import { Saving } from './saving.tsx'
import { Thread } from './thread.tsx'
import './person.css'

export function usePerson(at: string, onClose: () => void): Shown | undefined {
  const { people } = useWallet()
  const { network } = useSaved()
  const names = useNames()
  const open = useOpen()
  const [, of, edits] = /^\/people\/([^/]+)(\/edit)?$/.exec(at) ?? []
  if (!of) return undefined
  const saved = people.find((p) => p.network === network && p.address === of)
  if (edits || of === 'new')
    return {
      ...{ name: edits && saved ? t`Edit` : t`Save someone`, view: at },
      children: <Saving key={at} address={of} onClose={onClose} />,
    }
  const name = names(of)
  return {
    ...{ name: name ?? t`Not saved`, plain: true, view: at },
    ...(saved && {
      also: { name: t`Edit`, mark: <Pencil size={19} />, onPress: () => open(`/people/${of}/edit`) },
    }),
    children: <One key={of} {...{ of, name, saved }} />,
  }
}

function One({ of, name, saved }: { of: string; name?: string | undefined; saved?: Person | undefined }) {
  const { id } = useSaved()
  const { wallets } = useWallet()
  const [, go] = useLocation()
  const open = useOpen()
  const { known: like } = useStranger({ to: saved ? '' : of, said: {} })
  const says = useAlikeSays(like)
  const pay = () => {
    // How much, and of what, was meant for whoever it was written for.
    const clean = { amount: '', coin: 'native', item: undefined }
    // A name is looked up again. An address goes straight to the amount.
    if (saved?.star) writeWho(id, '', { typed: saved.star, ...clean })
    else writeWho(id, of, { ...withMemo(saved?.memo), ...clean })
    go('/send', { state: 'on' })
  }
  if (like)
    return (
      <div className="ck pn">
        <Alike known={like} other={of} says={says} />
        <Thread of={of} />
        <Foot>
          <Button onClick={() => open(`/people/${like}`)}>{t`See the one I know`}</Button>
        </Foot>
      </div>
    )
  return (
    <div className="ck pn">
      <div className="pn-top">
        <Portrait of={of} name={name} size={104} />
        {name && <h2 data-long={name.length > 18 || undefined}>{name}</h2>}
        {saved?.star && <p>{saved.star}</p>}
        <Ends of={of} />
        {saved?.memo && (
          <p>
            {t`Memo`} <b dir="auto">{memoSaid(saved.memo)}</b>
          </p>
        )}
        {!saved && !wallets.some((w) => w.owner === of) && (
          <button type="button" className="sw-pill" onClick={() => open(`/people/${of}/edit`)}>
            {t`Save a name`}
          </button>
        )}
      </div>
      <Thread of={of} memo={saved?.memo} />
      <Foot>
        <div className="sc-two">
          <Button quiet onClick={() => open('/receive/ask', { ...NOTHING, who: of })}>
            <ArrowDown size={20} /> {t({ message: 'Ask', context: 'A button: ask this person for money' })}
          </Button>
          <Button onClick={pay}>
            <ArrowUp size={20} /> {t`Pay`}
          </Button>
        </div>
      </Foot>
    </div>
  )
}
