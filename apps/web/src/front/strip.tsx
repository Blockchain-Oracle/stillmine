/** The banner returns with the header and leads to the dedicated bounty page. */
import { t } from '@lingui/core/macro'
import { left, useBounty } from './bounty.ts'

export function Strip() {
  const [it, now] = useBounty()
  const title = {
    checking: t`The $500 bounty`,
    unavailable: t`The $500 bounty`,
    soon: t`The $500 bounty opens soon`,
    open: t`The $500 bounty is live`,
    held: t`The $500 never moved`,
    moved: t`The bounty balance changed`,
  }[it.is]
  return (
    <a className="strip" href="/bounty">
      <b>{title}</b>
      <span className="strip-left">
        {it.is === 'open' ? <span dir="ltr">{left(it, now).join(':')}</span> : t`See how`}
      </span>
    </a>
  )
}
