/** What came by a link, before there's a wallet for it: from whom it is, what it is, and how far it got. */
import { AlertCircle, Link as Chain } from '../../icons.tsx'
import { Face } from '../face.tsx'
import { Logo } from '../pieces.tsx'
import { Figure } from './figure.tsx'
import type { TaleId } from './lines.ts'
import { isLight, Told } from './told.tsx'

export interface Going {
  is: Extract<TaleId, 'asks' | 'waits' | 'lands' | 'over' | 'back'>
  /** Whoever sent it, or asks for it. */
  who: string
  coin: string
  code: string
  /** Whoever has it now, where that's known. */
  to?: string | undefined
}
/** `reads`: nobody knows yet. `none`, `bad`: there's nothing to show. */
export type Way = Going | 'reads' | 'none' | 'bad'

export function OnTheWay({ way }: { way: Way }) {
  if (typeof way === 'string')
    return (
      <Figure reads={way === 'reads'}>
        {way === 'bad' ? <AlertCircle size={44} /> : <Chain size={44} />}
      </Figure>
    )
  const { is, who, to, coin, code } = way
  const theirs = <Face of={who} size={30} />
  return (
    <Told
      now={is}
      dark={isLight(who)}
      things={{
        ...(is === 'asks' ? { them: theirs } : { you: theirs }),
        ...(to && { them: <Face of={to} size={30} />, glad: <Face of={to} size={30} /> }),
        usdc: <Logo id={coin} code={code} />,
      }}
    />
  )
}
