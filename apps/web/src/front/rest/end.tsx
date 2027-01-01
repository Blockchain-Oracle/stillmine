/** The end of the page: our two lines close like a lock, and where else to go. */
import { t } from '@lingui/core/macro'
import { DOCS, SOURCE, X } from '@stillmine/core/config/links'
import { clamp, drawn, glides, mix, OTHER, type Point, placed, RING } from '@stillmine/ui/wires'
import { useEffect, useRef } from 'react'
import { Link } from 'wouter'
import { Stellar } from '../marks.tsx'
import { follows, still } from '../moves.ts'
import { Start } from '../start.tsx'

export const End = () => (
  <section className="last" data-place="yellow" data-ink="yellow">
    <div className="last-in">
      <div>
        <h2>{t`Yours in about 20 seconds.`}</h2>
        <Start />
      </div>
      <Lock />
    </div>
    <footer>
      <a className="last-name" href="#top">
        <img src="/mark.png" alt="" width={28} height={28} />
        <b>Stillmine</b>
      </a>
      <a href={DOCS}>{t`How it works`}</a>
      <a href={`${DOCS}/use/extension`}>{t`Chrome extension`}</a>
      <Link href="/try">{t`Look around first`}</Link>
      <a href={SOURCE}>{t`Source code`}</a>
      <a href={X} target="_blank" rel="me noreferrer">
        X @StillmineWallet
      </a>
      <a href={`${DOCS}/check/privacy`}>{t`Privacy`}</a>
      <a href="/credits.txt">{t`Credits`}</a>
    </footer>
  </section>
)

/** The two lines, and the parts of the second that go over the first: every other time they meet. */
function shuts(lock: SVGSVGElement) {
  const [under, line, over] = [...lock.querySelectorAll('path')] as [
    SVGPathElement,
    SVGPathElement,
    SVGPathElement,
  ]
  const moves = () => {
    const { top } = lock.getBoundingClientRect()
    const p = still() ? 1 : glides(clamp((innerHeight * 1.02 - top) / (innerHeight * 0.8)), 0, 1)
    const [r, turn] = [mix(60, 112, p), (p - 1) * Math.PI * 0.75]
    const [a, b] = [placed(RING, r, turn), placed(OTHER, r, turn)]
    under.setAttribute('d', drawn(b))
    line.setAttribute('d', drawn(a))
    const last = b.length - 1
    const out = (i: number) => Math.hypot((b[i] as Point)[0] - 150, (b[i] as Point)[1] - 150) > r
    let [d, met] = ['', 0]
    for (let i = 0; i < last; i++)
      if (out(i) !== out(i + 1) && !(met++ % 2))
        d += drawn(Array.from({ length: 11 }, (_, k) => b[(i - 5 + k + last) % last] as Point))
    over.setAttribute('d', d)
  }
  return follows({ fits: moves, moves }, [lock])
}
/** The wallet's own first page opens with it closed, so it goes over to there as it is. */
function Lock() {
  const lock = useRef<SVGSVGElement>(null)
  useEffect(() => shuts(lock.current as SVGSVGElement), [])
  return (
    <span className="lock" data-face-here="open" aria-hidden="true">
      <svg ref={lock} viewBox="0 0 300 300" aria-hidden="true">
        <path className="w-b" />
        <path className="w-a" />
        <path className="w-o" />
        <circle cx="150" cy="150" r="54" fill="#fff" />
      </svg>
      <Stellar />
    </span>
  )
}
