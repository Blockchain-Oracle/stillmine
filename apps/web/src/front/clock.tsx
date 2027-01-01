/** The bounty's clock, on its own page and on our front page. Only what changes moves, and never what's beside it. */
import './clock.css'
import { t } from '@lingui/core/macro'
import { Fragment, useState } from 'react'
import { type Bounty, left, two, useNow } from './bounty.ts'

function Digit({ is }: { is: string }) {
  const [[was, now], setShown] = useState<[string | undefined, string]>([undefined, is])
  if (is !== now) setShown([now, is])
  return (
    <span className="rolls">
      {was !== undefined && (
        <b key={was} data-goes="" aria-hidden="true">
          {was}
        </b>
      )}
      <b key={now} data-comes={was === undefined ? undefined : ''}>
        {now}
      </b>
    </span>
  )
}
/** A number that's alive: each of its digits rolls by itself. */
export const Rolls = ({ text }: { text: string }) => (
  <span className="rolling" dir="ltr">
    {[...text].map((c, i, all) => {
      // A place is what it is, and it's counted from the end: the last digit stays the last one when it gets longer.
      const place = all.length - i
      return /\p{Nd}/u.test(c) ? <Digit key={place} is={c} /> : <i key={place}>{c}</i>
    })}
  </span>
)

export function Clock({ it }: { it: Bounty }) {
  const [d, h, m, s] = left(it, useNow(it))
  const parts: [number, string][] = [
    [d, t({ message: 'days', comment: 'Under the number in a countdown' })],
    [h, t({ message: 'hours', comment: 'Under the number in a countdown' })],
    [m, t({ message: 'minutes', comment: 'Under the number in a countdown' })],
    [s, t({ message: 'seconds', comment: 'Under the number in a countdown' })],
  ]
  const still = it.is === 'held' || it.is === 'moved' || !it.opens
  return (
    <div className="clock" data-still={still ? '' : undefined} role="timer" dir="ltr">
      <div>
        {parts.map(([n, says], i) => (
          <Fragment key={says}>
            {i > 0 && <i aria-hidden="true" />}
            <span className="clock-part">
              <Rolls text={two(n)} />
              <em dir="auto">{says}</em>
            </span>
          </Fragment>
        ))}
      </div>
    </div>
  )
}
