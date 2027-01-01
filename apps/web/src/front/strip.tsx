/** Over our front page: we're live on Stellar, what one address did there running past, and the bounty. */
import { Trans, useLingui } from '@lingui/react/macro'
import { DOCS } from '@stillmine/core/config/links'
import { withWords } from '@stillmine/ui'
import { lazy, Suspense } from 'react'
import { Link } from 'wouter'
import { left, prize, two, useBounty, useNow } from './bounty.ts'
import { Stellar } from './marks.tsx'

/** It comes a moment after the first picture, with the rest of the page. */
const Tape = lazy(
  withWords(
    () => import('./rest/tape.tsx'),
    (l) => import(`./rest/locales/more-${l}.po`),
  ),
)

export function Strip() {
  const { t } = useLingui()
  const it = useBounty()
  const [d, h, m, s] = left(it, useNow(it))
  const money = prize(it)
  // What it says where there's room, and everywhere else.
  const [says, short = says] = {
    soon: [t`Soon: hack our wallet and keep the ${money}`, t`${money} bounty`],
    open: [t`A ${money} bounty is on: hack our wallet and keep the money`, t`${money} bounty`],
    held: [t`Nobody took the ${money}`],
    moved: [t`Somebody took the ${money}`],
  }[it.is]
  // Only once there's a day to count to.
  const counts = it.is === 'open' || (it.is === 'soon' && !!it.opens)
  return (
    <div className="strip">
      <a className="strip-live" href={`${DOCS}/check/contracts`}>
        <Stellar />
        <span>
          <Trans>
            Live on <i>Stellar </i>Mainnet
          </Trans>
        </span>
      </a>
      <div className="strip-tape">
        <Suspense>
          <Tape />
        </Suspense>
      </div>
      <Link className="strip-prize" href="/bounty">
        <span>{says}</span>
        <span>{short}</span>
        {counts && (
          <time dir="ltr">
            {t`${d} days`} {two(h)}:{two(m)}:{two(s)}
          </time>
        )}
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </Link>
    </div>
  )
}
