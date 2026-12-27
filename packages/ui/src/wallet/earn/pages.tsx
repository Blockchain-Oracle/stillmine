/** On the website and in the extension everything the pool can do is in the drawer over Earn. The phone's app has pages. */
import { Redirect } from 'wouter'

export const EarnDoes = (_: { does: string; step?: string | undefined }) => <Redirect to="/earn" replace />
