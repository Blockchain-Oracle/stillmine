/** The bounty in one line, over everything. */
import { t } from '@lingui/core/macro'
import { left, two, useBounty } from './bounty.ts'
import { Letters } from './letters.tsx'

export function Strip() {
  const [it, now] = useBounty()
  const says = {
    soon: [t`Soon: our secret key, and $500 behind it`, t`Soon: $500 if you can move it`],
    open: [t`Here’s our secret key. Move the $500 and keep it`, t`Move our $500 and keep it`],
    held: [t`14 days with our secret key, and the $500 never moved`, t`The $500 never moved`],
    moved: [t`Somebody moved the $500. Here’s what we know`, t`Somebody moved the $500`],
  }[it.is]
  const [d, h, m, s] = left(it, now)
  return (
    <a className="strip" href="#bounty">
      <b>
        <span>{says[0]}</span>
        <span>{says[1]}</span>
      </b>
      <span className="strip-key" dir="ltr" aria-hidden="true">
        <Letters it={it} now={now} row />
      </span>
      <span className="strip-left">
        {it.is === 'open' ? (
          <span dir="ltr">
            {t`${d} days`} {two(h)}:{two(m)}:{two(s)}
          </span>
        ) : (
          t`See how`
        )}
      </span>
    </a>
  )
}
