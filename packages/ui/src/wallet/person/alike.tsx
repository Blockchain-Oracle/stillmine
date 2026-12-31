/** An address that reads like one they know, and isn't: thieves make them with the same two ends. */
import { t } from '@lingui/core/macro'
import { short } from '@stillmine/core/words'
import { useCalled } from '../bindings.tsx'
import { Compared } from '../pieces-more.tsx'
import { Portrait } from '../send/portrait.tsx'

/** Their pictures stand side by side, and the letters that differ stand out under them. */
export function Alike({ known, other, says }: { known: string; other: string; says: string }) {
  const name = useCalled()(known)
  // Its short form is the other one's too, so it can't tell them apart.
  const plain = name === short(known)
  const called = plain ? t`The one you know` : name
  return (
    <div className="pn-alike">
      <ul className="py-two">
        <li>
          <Portrait of={known} name={plain ? undefined : name} size={92} />
          <b>{called}</b>
        </li>
        <li data-wrong>
          <Portrait of={other} size={92} />
          <b>{t`The new one`}</b>
        </li>
      </ul>
      <p className="py-lead" role="alert">
        {says}
      </p>
      <Compared known={known} knownAs={called} other={other} />
    </div>
  )
}
export function useAlikeSays(known?: string): string {
  const name = useCalled()(known ?? '')
  return known && name !== short(known)
    ? t`This isn’t ${name}. It only looks like their address.`
    : t`This only looks like an address you know.`
}
