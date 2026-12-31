/** Which ones they want to see: from how much, which kind and which coin. The list changes behind it while it's open. */
import { t } from '@lingui/core/macro'
import { LIVE_FROM } from '@stillmine/core/social'
import { useState } from 'react'
import { Sorted } from '../../icons/bold-market.tsx'
import { useWhole } from '../amount/rows.tsx'
import { Sheet } from '../sheet.tsx'
import { ThingLogo } from '../thing.tsx'
import { useThing } from './asks.ts'
import { coinOf } from './words.tsx'

export type Kind = 'all' | 'coin' | 'perp' | 'round'
export interface Sifted {
  from?: number
  coin?: string
  kind?: Kind
}
const KINDS: [Kind, () => string][] = [
  ['all', () => t`Everything`],
  ['coin', () => t`Coins`],
  ['perp', () => t`Long or short`],
  ['round', () => t`Up or Down`],
]

export function Sift({
  is,
  coins,
  live,
  onIs,
}: {
  is: Sifted
  /** Which ones there are to choose from. */
  coins?: readonly string[]
  /** It's about the last hour on Stellar, where how much says more than which kind. */
  live?: boolean
  onIs: (is: Sifted) => void
}) {
  const [open, setOpen] = useState(false)
  const whole = useWhole()
  const thing = useThing()
  const { from = LIVE_FROM[0], coin, kind = 'all' } = is
  const said = [
    coin && coinOf(thing(coin)),
    !live && kind !== 'all' && KINDS.find(([k]) => k === kind)?.[1](),
    live && from > LIVE_FROM[0] && `${whole(from)}+`,
  ].filter(Boolean)
  return (
    <>
      <button
        type="button"
        className="so-sift"
        data-is={said.length ? '' : undefined}
        aria-label={t`Show only some of them`}
        onClick={() => setOpen(true)}
      >
        <Sorted size={18} />
        {said.length ? said.join(', ') : t`All`}
      </button>
      <Sheet
        of={
          open
            ? {
                ...{ name: t`Show only`, view: 'sift', dim: 'light' as const },
                children: (
                  <div className="so-chips">
                    <h4>{live ? t`From` : t`What`}</h4>
                    <div>
                      {live
                        ? LIVE_FROM.map((v) => (
                            <button
                              key={v}
                              type="button"
                              aria-pressed={v === from}
                              onClick={() => onIs({ ...is, from: v })}
                            >
                              {whole(v)}
                            </button>
                          ))
                        : KINDS.map(([k, name]) => (
                            <button
                              key={k}
                              type="button"
                              aria-pressed={k === kind}
                              onClick={() => onIs({ ...is, kind: k })}
                            >
                              {name()}
                            </button>
                          ))}
                    </div>
                    {!!coins?.length && (
                      <>
                        <h4>{t`Which coin`}</h4>
                        <div>
                          <button
                            type="button"
                            aria-pressed={!coin}
                            onClick={() => {
                              const { coin: _, ...rest } = is
                              onIs(rest)
                            }}
                          >{t`Any`}</button>
                          {coins.map((c) => (
                            <button
                              key={c}
                              type="button"
                              aria-pressed={c === coin}
                              onClick={() => onIs({ ...is, coin: c })}
                            >
                              <ThingLogo of={thing(c)} plain />
                              {thing(c).code}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                ),
              }
            : undefined
        }
        onClose={() => setOpen(false)}
      />
    </>
  )
}
