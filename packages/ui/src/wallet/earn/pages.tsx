/** An address from before, for one thing with the pool. The page does it all now, and opens on that. */
import { Redirect } from 'wouter'
import { earnOn, isDoes } from './at.ts'

export const EarnDoes = ({ does }: { does: string; step?: string | undefined }) => (
  <Redirect to="/earn" replace state={isDoes(does) ? earnOn(does) : undefined} />
)
