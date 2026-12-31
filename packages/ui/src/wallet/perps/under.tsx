/** Under the graph: how far this coin goes in a day, its numbers, and the ways on from here. */
import { t } from '@lingui/core/macro'
import type { TradeCoin } from '@stillmine/core/config'
import { buyOf, type Thing } from '@stillmine/core/market'
import type { By } from '@stillmine/core/trade/check'
import type { ReactNode } from 'react'
import { Help, Onward } from '../../icons/bold-market.tsx'
import { Out } from '../../icons/bold-round.tsx'
import noether from '../../logos/sites/noether.png'
import { useWhole } from '../amount/rows.tsx'
import { useAroundWallet, useMoney, useSaved } from '../bindings.tsx'
import { useFacts } from '../market/asks.ts'
import { Bars, Between, Box } from '../market/figures.tsx'
import { ThingLogo } from '../thing.tsx'
import { From } from '../watch.tsx'
import { NAME, nameOf } from './words.ts'

const SITE = { noether: 'https://noether.exchange', zenex: 'https://zenex.trade' }

export function Under({
  on,
  of: it,
  usd,
  by,
  onCoin,
  onHelp,
  children,
}: {
  on: TradeCoin
  of: Thing
  usd: number
  by: By
  onCoin: () => void
  onHelp: () => void
  /** The days, first of all. */
  children: ReactNode
}) {
  const { price, rough } = useMoney()
  const { server } = useAroundWallet()
  const { place, network } = useSaved()
  const whole = useWhole()
  const { data: facts } = useFacts(it.id)
  const volume = facts?.volume
  const boxes: ReactNode[] = [
    <Box
      key="volume"
      name={it.on || volume?.on === 'stellar' ? t`Stellar volume` : t`Hyperliquid volume`}
      is={rough(volume?.day ?? it.volume)}
    >
      {volume && volume.days.length > 1 && <Bars of={volume.days} />}
    </Box>,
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
    facts?.year && (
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
  const name = nameOf(on)
  const ten = whole(10)
  return (
    <div className="cp-panel lv-under">
      {children}
      <section className="fg-boxes" data-n={boxes.length}>
        {boxes}
      </section>
      <section className="cp-rows">
        <button type="button" className="cp-row" onClick={onCoin}>
          <span>
            <ThingLogo of={it} />
          </span>
          <span>
            <b>{buyOf(it, network) ? t`Buy ${name} itself` : t`About ${name}`}</b>
            <small>
              {it.id === 'native'
                ? t`Stellar’s own coin`
                : !it.on
                  ? t`What it is, and its numbers`
                  : it.by
                    ? t`On Stellar, made by ${it.by}`
                    : t`On Stellar`}
            </small>
          </span>
          <Onward size={18} />
        </button>
        <button type="button" className="cp-row" onClick={onHelp}>
          <span className="cp-mark">
            <Help size={21} />
          </span>
          <span>
            <b>{t`How long and short work`}</b>
            <small>{t`Try it with ${ten} that isn’t there`}</small>
          </span>
          <Onward size={18} />
        </button>
        {by !== 'blend' && (
          <a className="cp-row" href={SITE[by]} target="_blank" rel="noreferrer">
            <span className="lv-runs">
              <img src={by === 'noether' ? noether : server.wayLogo(by)} alt="" width={42} height={42} />
            </span>
            <span>
              <b>{t`Runs on ${NAME[by]}`}</b>
              <small>{t`Its contract holds what’s put in`}</small>
            </span>
            <Out size={18} />
          </a>
        )}
      </section>
      {place.friendbot && <From />}
    </div>
  )
}
