/** Between them and where their money works, whichever way it goes. */
import { type Earn, goesIn } from '@stillmine/core/flow'
import blend from '../../logos/blend.png'
import { useSaved } from '../bindings.tsx'
import { Face } from '../face.tsx'
import { aCoin } from '../send/portrait.tsx'
import type { Ends } from '../swap/crossing.tsx'

export function useSidesOf(w: Earn): Ends {
  const { owner, name } = useSaved()
  const [me, there] = [
    <Face key="me" of={owner} name={name} size={76} />,
    <span key="there" className="er-pool">
      <img src={blend} alt="" />
    </span>,
  ]
  const [from, to] = goesIn(w.does) ? [me, there] : [there, me]
  return { from, to, goes: () => aCoin(w.coin.id) }
}
