/** Where the backup words are: a sheet on its way into an envelope, and then sealed with the wallet's own face. */
import { useId } from 'react'
import { Face } from '../face.tsx'
import { printOf } from './print.ts'

/** Numbers and words, as far away as a drawing is. */
const LINES = [46, 52, 38, 58, 44, 50, 54, 40, 48, 56, 42, 46]
  .map((long, i) => `M${i % 2 ? 150 : 54} ${92 + Math.floor(i / 2) * 22}h8m8 0h${long}`)
  .join('')

/** `out`: the sheet stands out of it. `in`: it's back inside. `sealed`: it's shut, and their face is on it. */
export function Envelope({ is, owner, name }: { is: 'out' | 'in' | 'sealed'; owner: string; name: string }) {
  const id = useId()
  return (
    <div className="ev" data-is={is} aria-hidden="true">
      <svg viewBox="0 0 280 226" aria-hidden="true">
        <defs>
          <clipPath id={`${id}a`}>
            <path d="M8 96L132 10Q140 5 148 10L272 96V204A14 14 0 0 1 258 218H22A14 14 0 0 1 8 204Z" />
          </clipPath>
          <clipPath id={`${id}b`}>
            <path d="M0 -100H280V212H0Z" />
          </clipPath>
        </defs>
        <g className="ev-back">
          <path d="M8 96L132 10Q140 5 148 10L272 96Z" className="ev-inside" />
        </g>
        <path d="M8 96H272V200H8Z" className="ev-inside" />
        <g clipPath={`url(#${id}a)`} className="ev-print">
          <path d={printOf(owner, 280, 218)} />
        </g>
        <g clipPath={`url(#${id}b)`}>
          <g className="ev-sheet">
            <rect x="34" y="70" width="212" height="180" rx="10" />
            <path d={LINES} />
          </g>
        </g>
        <path
          className="ev-front"
          d="M8 96L132 170Q140 175 148 170L272 96V204A14 14 0 0 1 258 218H22A14 14 0 0 1 8 204Z"
        />
        <path className="ev-fold" d="M13 213L112 158M267 213L168 158" />
        <path className="ev-flap" d="M8 96L132 176Q140 181 148 176L272 96Z" />
      </svg>
      <span className="ev-seal">
        <Face of={owner} name={name} size={62} />
      </span>
    </div>
  )
}
