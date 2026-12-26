/** Which coin they want: the ones they have, some that are well known, and a way to any other. */
import { t } from '@lingui/core/macro'
import { FIRST_COINS } from '@stillmine/core/config'
import { Plus } from '../../icons.tsx'
import { useListed, useMaker, useSaved } from '../bindings.tsx'
import { Title, useOpen } from '../frame.tsx'
import { CoinLine, codeOf, Logo } from '../pieces.tsx'
import { useSwap } from './draft.ts'

const MORE = 6

export function WhichInto({ now, onPick }: { now: string; onPick: (id: string) => void }) {
  const { network } = useSaved()
  const { list } = useSwap()
  const listed = useListed(network === 'mainnet')
  const maker = useMaker()
  const open = useOpen()
  const known = network === 'mainnet' ? [...listed.keys()] : FIRST_COINS[network]
  const others = known.filter((id) => !list.some((h) => h.id === id)).slice(0, MORE)
  return (
    <>
      <Title className="sc-title">{t`Which coin do you want?`}</Title>
      <ul className="sc-list">
        {list.map((h) => (
          <li key={h.id}>
            <button
              type="button"
              className="sc-row"
              aria-current={h.id === now || undefined}
              onClick={() => onPick(h.id)}
            >
              <CoinLine of={h} />
            </button>
          </li>
        ))}
        {others.map((id) => {
          const code = codeOf(id)
          const name = listed.get(id)?.name
          const by = maker({ id, issuer: id.split(':')[1] ?? '' })
          return (
            <li key={id}>
              <button
                type="button"
                className="sc-row"
                aria-current={id === now || undefined}
                onClick={() => onPick(id)}
              >
                <Logo id={id} code={code} />
                <span className="sc-what">
                  <b>{name ?? code}</b>
                  <small>{name ? `${code} · ${by}` : by}</small>
                </span>
              </button>
            </li>
          )
        })}
        <li>
          <button type="button" className="sc-row" onClick={() => open('/protection/coin', { swaps: true })}>
            <span className="sc-mark">
              <Plus size={20} />
            </span>
            <span className="sc-what">
              <b>{t`Another coin`}</b>
              <small>{t`Find it by its name`}</small>
            </span>
          </button>
        </li>
      </ul>
    </>
  )
}
