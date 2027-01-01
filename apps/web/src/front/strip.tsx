/** The banner over our front page: there's a bounty, and where it is. */
import { t } from '@lingui/core/macro'
import { Link } from 'wouter'
import { left, prize, two, useBounty, useNow } from './bounty.ts'

export function Strip() {
  const it = useBounty()
  const [d, h, m, s] = left(it, useNow(it))
  const money = prize(it)
  // What it says where there's room, and on a phone.
  const [says, short = says] = {
    soon: [t`Soon: hack our wallet and keep the ${money}`, t`Soon: a ${money} bounty`],
    open: [t`A ${money} bounty is on: hack our wallet and keep the money`, t`A ${money} bounty is on`],
    held: [t`Nobody took the ${money}`],
    moved: [t`Somebody took the ${money}`],
  }[it.is]
  // Only once there's a day to count to.
  const counts = it.is === 'open' || (it.is === 'soon' && !!it.opens)
  return (
    <Link className="strip" href="/bounty">
      <b>
        <span>{says}</span>
        <span>{short}</span>
      </b>
      <span className="strip-left">
        {counts && (
          <span dir="ltr">
            {t`${d} days`} {two(h)}:{two(m)}:{two(s)}
          </span>
        )}
        <span className={counts ? 'wide' : undefined}>{it.is === 'open' ? t`Try it` : t`See it`}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </span>
    </Link>
  )
}
