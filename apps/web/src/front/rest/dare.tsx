/** The $500 bounty on our front page: the dare, its clock, and the way to its own page. */
import { t } from '@lingui/core/macro'
import { clamp } from '@stillmine/ui/wires'
import { useEffect, useRef } from 'react'
import { Link } from 'wouter'
import { prize, useBounty } from '../bounty.ts'
import { Clock } from '../clock.tsx'
import { follows, still } from '../moves.ts'

/** It comes as large as a card, and fills the page when it's here. */
function spreads(dare: HTMLElement, poster: HTMLElement) {
  const moves = () => {
    const p = still() ? 1 : clamp((innerHeight - dare.getBoundingClientRect().top) / (innerHeight * 0.92))
    const e = 1 - (1 - p) ** 2
    poster.style.transform = p >= 1 ? 'none' : `scale(${0.6 + 0.4 * e})`
    poster.style.borderRadius = `${64 * (1 - e)}px`
  }
  return follows({ fits: moves, moves }, [dare])
}

export function Dare() {
  const it = useBounty()
  const [dare, poster] = [useRef<HTMLElement>(null), useRef<HTMLDivElement>(null)]
  useEffect(() => spreads(dare.current as HTMLElement, poster.current as HTMLElement), [dare, poster])
  const money = prize(it)
  const title = {
    soon: t`Hack our wallet.\nKeep the ${money}.`,
    open: t`Hack our wallet.\nKeep the ${money}.`,
    held: t`Nobody\ntook the ${money}.`,
    moved: t`Somebody\ntook the ${money}.`,
  }[it.is]
  const says = {
    soon: t`Soon we’ll even give you its secret key.`,
    open: t`We even give you its secret key.`,
    held: t`Everybody had its secret key for 14 days.`,
    moved: t`We’re finding out how, and we’ll write it down here.`,
  }[it.is]
  return (
    <section ref={dare} className="dare" id="bounty" data-place="bounty">
      <div ref={poster} className="poster">
        <h2>{title}</h2>
        <Clock it={it} />
        <div className="po-end">
          <p>{says}</p>
          <Link className="fr-btn" data-lit href="/bounty">
            {t`See the bounty`}
          </Link>
        </div>
      </div>
    </section>
  )
}
