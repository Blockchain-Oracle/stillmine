/**
 * The receipt. It comes out of a slot over the drawer's button, its top first, so who and how much are read before
 * anything else. Only money that really arrived is printed. One that's opened later is already out.
 */
import { t } from '@lingui/core/macro'
import type { NetworkId } from '@stillmine/core/config'
import { type CSSProperties, type ReactNode, useLayoutEffect, useRef } from 'react'
import { LinkExternal } from '../../icons.tsx'
import { Code } from '../code.tsx'
import { codeOf, Logo } from '../pieces.tsx'
import { recordOf } from '../pieces-more.tsx'

/** How much paper comes at a time, in pixels, and how long each takes with the rest after it, in milliseconds. */
const [LINE, EACH] = [20, 74]
/** A printer feeds a line and stops. It moves for the first part of each step. */
const byLines = (n: number) =>
  `linear(0, ${Array.from({ length: n }, (_, i) => {
    const to = ((i + 1) / n).toFixed(4)
    return `${to} ${(((i + 0.55) / n) * 100).toFixed(2)}%, ${to} ${(((i + 1) / n) * 100).toFixed(2)}%`
  }).join(', ')})`

export function Paper({
  mark,
  says,
  big,
  coin,
  tone,
  under,
  note,
  prints,
  code,
  children,
}: {
  /** Whoever, or whatever, it's about. */
  mark: ReactNode
  says?: ReactNode
  /** The amount. */
  big?: string | undefined
  /** Whose logo stands beside it, when somebody's face is what stands above. */
  coin?: string | undefined
  tone?: 'in' | 'out' | undefined
  under?: ReactNode
  /** What they should know about it first. */
  note?: ReactNode
  /** It landed a moment ago, while they were looking. */
  prints?: boolean
  /** Its public record, for whoever wants to check it. */
  code?: { network: NetworkId; hash: string } | undefined
  children?: ReactNode
}) {
  const sheet = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const el = sheet.current
    if (!prints || !el || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const lines = Math.round(el.offsetHeight / LINE)
    el.animate([{ translate: '0 100%' }, { translate: '0 0' }], {
      ...{ duration: lines * EACH, easing: byLines(lines), fill: 'backwards' },
    })
  }, [prints])
  return (
    <div className="pp">
      <article className="pp-sheet" ref={sheet}>
        <header className="pp-top">
          {mark}
          {says && <p>{says}</p>}
          {big && (
            <b data-tone={tone} style={{ '--n': big.length + (coin ? 2 : 0) } as CSSProperties} dir="ltr">
              {coin && <Logo id={coin} code={codeOf(coin)} />}
              {coin ? <span>{big}</span> : big}
            </b>
          )}
          {under && <small>{under}</small>}
        </header>
        {note && <p className="pp-note">{note}</p>}
        {children && <dl className="pp-facts">{children}</dl>}
        {code && <Stub {...code} />}
      </article>
    </div>
  )
}
export const Said = ({ name, children }: { name: string; children: ReactNode }) => (
  <div>
    <dt>{name}</dt>
    <dd>{children}</dd>
  </div>
)

/** Under the tear line: the code opens Stellar's own page about it, on this device or on somebody else's. */
function Stub({ network, hash }: { network: NetworkId; hash: string }) {
  const at = recordOf(network, hash)
  return (
    <a className="pp-stub" href={at} target="_blank" rel="noreferrer">
      <Code text={at} name={t`Its public record, as a code`} />
      <span>
        <b>
          {t`Public record`} <LinkExternal size={15} />
        </b>
        <small>{t`Anyone can check this payment on Stellar.`}</small>
        <small dir="ltr" className="pp-hash">
          {hash.slice(0, 6)}…{hash.slice(-6)}
        </small>
      </span>
    </a>
  )
}
