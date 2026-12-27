/** Never a page here: it opens in the drawer over whatever they're doing. The phone's app has a page under this name. */
import { Redirect } from 'wouter'

export const CoinPage = () => <Redirect to="/" replace />
