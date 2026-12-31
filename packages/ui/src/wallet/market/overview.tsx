/** What's worth knowing at a glance: what it earns, and each number with a small picture of what it means. */
import { t } from '@lingui/core/macro'
import { ROUNDS } from '@stillmine/core/config'
import { isSteady, type Thing } from '@stillmine/core/market'
import type { Facts } from '@stillmine/core/market/facts'
import { ltr, percent } from '@stillmine/core/say'
import { type ReactNode, useMemo } from 'react'
import { Flask, Lock } from '../../icons/bold-coin.tsx'
import { Onward } from '../../icons/bold-market.tsx'
import { useHide, useMoney, useSaved } from '../bindings.tsx'
import { perpOf } from '../perps/at.ts'
import { CoinPerp } from '../perps/offers.tsx'
import { CoinRound } from '../rounds/offers.tsx'
import { coinOf } from '../rounds/words.ts'
import { nameOf } from '../thing-names.ts'
import { From } from '../watch.tsx'
import { Bars, Between, Box, Crowd, Days, daysOf, Level } from './figures.tsx'
import { counted, roughly } from './since.ts'

/** A high of long ago that's this many times today's price was one odd trade, not a price anybody paid. */
const ODD = 1_000
/** How many days there's room for, on a phone and on a computer. */
const [SOME, ALL] = [120, 365]
/** What the example is counted with, for somebody who has none. In dollars. */
const EXAMPLE = 100

export function Overview({
  of: it,
  facts,
  worth,
  standIn,
  wide,
  onEarn,
  onHolders,
  onSafety,
}: {
  of: Thing
  facts: Facts | undefined
  /** What they have of it, in dollars. */
  worth: number
  /** On Testnet we make it ourselves, and it follows the real one's price. */
  standIn: boolean
  wide: boolean
  onEarn: () => void
  onHolders: () => void
  onSafety: () => void
}) {
  const { price, rough, money } = useMoney()
  const { place, network } = useSaved()
  const hide = useHide()
  const steady = isSteady(it)
  const { usd } = it
  const round = ROUNDS[network] && coinOf(it.id)
  const perp = perpOf(network, it)
  const days = useMemo(
    () => (facts?.closes && !steady ? daysOf(facts.closes, usd, wide ? ALL : SOME) : []),
    [facts?.closes, steady, usd, wide],
  )
  const parts = useMemo(() => facts?.held?.top.map((h) => h.part), [facts?.held])
  const many = facts?.held?.many ?? it.holders
  const { supply, ever, volume } = facts ?? {}
  const boxes: ReactNode[] = [
    <Box
      key="volume"
      name={it.on || volume?.on === 'stellar' ? t`Stellar volume` : t`Hyperliquid volume`}
      is={rough(volume?.day ?? it.volume)}
    >
      {volume && volume.days.length > 1 && <Bars of={volume.days} />}
    </Box>,
    it.on && many && (
      <Box key="many" name={t`Accounts with some`} is={counted(many)} {...(parts && { onPress: onHolders })}>
        {parts && <Crowd parts={parts} />}
      </Box>
    ),
    supply && (
      <Box
        key="cap"
        name={t`Market cap`}
        is={rough(supply.units * usd)}
        under={
          supply.used
            ? t`${ltr(`${roughly(supply.units)} ${it.code}`)} in use`
            : t`${ltr(`${roughly(supply.units)} ${it.code}`)} on Stellar`
        }
      />
    ),
    ever && ever / usd < ODD && !steady && (
      <Box key="ever" name={t`Highest ever`} is={price(ever)} under={t`${percent(usd / ever, 0)} of it now`}>
        <Level part={usd / ever} />
      </Box>
    ),
    facts?.day && (
      <Box key="day" name={t`Today`}>
        <Between
          low={Math.min(facts.day[0], usd)}
          high={Math.max(facts.day[1], usd)}
          now={usd}
          says={price}
        />
      </Box>
    ),
    facts?.year && !steady && (
      <Box key="year" name={t`A year`}>
        <Between
          low={Math.min(facts.year[0], usd)}
          high={Math.max(facts.year[1], usd)}
          now={usd}
          says={price}
        />
      </Box>
    ),
  ].filter(Boolean)
  const rate = it.rate && it.rate.own + (it.rate.more ?? 0)
  const has = worth >= 1 ? worth : EXAMPLE
  return (
    <>
      {(rate || it.one || standIn || round || perp) && (
        <section className="cp-rows">
          {rate && (
            <button type="button" className="cp-earns" onClick={onEarn}>
              <b className="cp-rate">{ltr(percent(rate))}</b>
              <span>
                <b>{t`a year with ${it.code}`}</b>
                <small>
                  {worth >= 1
                    ? t`Your ${hide(money(has))} would bring about ${hide(money(has * rate))}`
                    : t`${money(has)} brings about ${money(has * rate)}`}
                </small>
              </span>
              <Onward size={18} />
            </button>
          )}
          {perp && <CoinPerp on={perp} />}
          {round && <CoinRound coin={round} />}
          {standIn && (
            <div className="cp-row">
              <span className="cp-mark">
                <Flask size={21} />
              </span>
              <span>
                <b>{t`On Testnet this is our stand-in for ${nameOf(it)}`}</b>
                <small>{t`It follows the real one’s price. The rest here is about the real one.`}</small>
              </span>
            </div>
          )}
          {it.one && (
            <button type="button" className="cp-row" onClick={onSafety}>
              <span className="cp-mark">
                <Lock size={21} />
              </span>
              <span>
                <b>{t`A real ${nameOf(it)} behind each one`}</b>
                <small>{t`One for one, says ${it.by ?? ''}`}</small>
              </span>
              <Onward size={18} />
            </button>
          )}
        </section>
      )}
      <section className="fg-boxes" data-n={boxes.length}>
        {boxes}
      </section>
      {!steady && (
        <section>
          {facts ? <Days of={days} price={price} /> : <div className="fg-days fg-waits" aria-hidden="true" />}
        </section>
      )}
      {place.friendbot && <From />}
    </>
  )
}
