/**
 * Adding money and taking it out, in the drawer over whatever they were doing. Every way in is a line that runs into them,
 * and taking money out is the same picture turned over. The phone's app has pages of its own for both.
 */
import { t } from '@lingui/core/macro'
import { FIRST } from '@stillmine/core/config/others'
import { locale, ltr } from '@stillmine/core/say'
import { type ReactNode, useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import binance from '../../logos/exchanges/binance.svg'
import coinbase from '../../logos/exchanges/coinbase.svg'
import kraken from '../../logos/exchanges/kraken.svg'
import stellar from '../../logos/networks/stellar.svg'
import xlm from '../../logos/xlm.svg'
import { way } from '../above.ts'
import { MARKS } from '../across/marks.tsx'
import { useTestMoney } from '../add.tsx'
import { useHome, useNews, useSaved } from '../bindings.tsx'
import { aboutMoney, writeDraft } from '../draft.ts'
import { useOpen } from '../frame.tsx'
import { Landed } from '../paid/index.tsx'
import { offline, TextButton } from '../pieces-more.tsx'
import type { Shown } from '../sheet.tsx'
import { Foot } from '../swap/deal.tsx'
import { writeSwap } from '../swap/draft.ts'
import { USUAL } from '../swap/sides.ts'
import { Exchange } from './exchange.tsx'
import { type Way, Ways } from './ways.tsx'
import './topup.css'

/** Milliseconds the line takes to reach them, before the money is shown. As long as in the styles. */
const REACHES = 420

const NETWORKS = FIRST.map((p) => MARKS[p])
const EXCHANGES = [coinbase, binance, kraken]

export function useTopUp(at: string, onClose: () => void): Shown | undefined {
  const step = /^\/add(?:\/(out|exchange))?$/.exec(at)
  const is = step ? (step[1] ?? 'in') : undefined
  const news = useNews()
  /** They've read it, and want to add more. */
  const [read, setRead] = useState(news)
  const fresh = is && is !== 'out' && news !== read ? news : undefined
  const free = useTestMoney()
  /** The line is full, so it may be shown. */
  const [full, setFull] = useState(false)
  useEffect(() => {
    if (!free.got) return setFull(false)
    const id = setTimeout(() => setFull(true), REACHES)
    return () => clearTimeout(id)
  }, [free.got])
  const again = () => {
    setRead(news)
    free.clear()
  }
  const [was, setWas] = useState(is)
  if (was !== is) {
    setWas(is)
    if (!is || !was) setRead(news)
    // One that's still on its way goes on, and is told wherever they are by then.
    if (!is) free.clear()
  }
  if (!is) return undefined

  // What they asked for is on its way to the same place, and it isn't told twice.
  if (free.got ? full : fresh && !free.busy)
    return {
      ...{ name: t`Arrived`, view: 'came' },
      children: <Landed of={fresh} free={free.got} again={t`Add more`} {...{ onClose }} onAgain={again} />,
    }
  if (is === 'exchange') return { name: t`From an exchange`, view: is, children: <Exchange /> }
  return {
    ...{ name: is === 'out' ? t`Take money out` : t`Add money`, view: 'ways' },
    children: is === 'out' ? <Out /> : <In free={free} />,
  }
}

const soon = () => t`In a few seconds`
/** It's Circle's own number for the ones most people come from. */
const over = () => t`USDC in ~30 seconds`

function In({ free }: { free: ReturnType<typeof useTestMoney> }) {
  const { id, place } = useSaved()
  const { data } = useHome()
  const { online } = useAround()
  const [, go] = useLocation()
  const open = useOpen()
  /** Nobody ever sent it anything, so Stellar doesn't know it yet, and nothing but XLM can land there. */
  const closed = data?.opened === false
  const amount = ltr(`${new Intl.NumberFormat(locale()).format(10_000)} XLM`)
  const ways: Way[] = [
    ...(place.friendbot
      ? [
          {
            ...{ id: 'free', name: amount, marks: [xlm] },
            says: free.busy ? t`On its way` : t`Free on Testnet, in seconds`,
            act: free.busy ? undefined : t`Get`,
            full: free.got ? 1 : free.sent ? 0.8 : free.busy ? 0.4 : 0,
            ...(free.can && !free.busy && { onPress: free.ask }),
          },
        ]
      : []),
    {
      ...{ id: 'stellar', name: t`Stellar wallet`, says: soon(), marks: [stellar] },
      onPress: () => open('/receive'),
    },
    {
      ...{ id: 'network', name: t`Another network`, marks: NETWORKS },
      says: closed ? t`After your first XLM` : over(),
      ...(!closed && {
        onPress: () => {
          writeSwap(id, { giveAt: USUAL, intoAt: undefined, amount: '', of: undefined })
          go('/swap', { replace: true, state: 'bridge' })
        },
      }),
    },
    {
      ...{ id: 'exchange', name: t`Exchange`, marks: EXCHANGES },
      // They only send on Mainnet, where nobody would be waiting for it at this address.
      says: place.friendbot ? t`Only on Mainnet` : t`Usually within an hour`,
      ...(!place.friendbot && { onPress: () => open('/add/exchange') }),
    },
  ]
  // On Mainnet that's where most people have it.
  if (!place.friendbot) ways.unshift(...ways.splice(-1))
  return (
    <Either
      {...{ ways }}
      wrong={online ? free.problem : offline()}
      other={data?.opened ? t`Take money out` : undefined}
      onOther={() => go('/add/out', { replace: true, state: way() })}
    />
  )
}

function Out() {
  const { id, place } = useSaved()
  const [, go] = useLocation()
  const pay = () => {
    aboutMoney(id)
    writeDraft(id)
    go('/send', { replace: true })
  }
  const ways: Way[] = [
    {
      ...{ id: 'stellar', name: t`Person or wallet`, says: soon(), marks: [stellar] },
      onPress: pay,
    },
    {
      ...{ id: 'network', name: t`Another network`, says: over(), marks: NETWORKS },
      onPress: () => {
        writeSwap(id, { giveAt: undefined, intoAt: USUAL, amount: '', of: undefined })
        go('/swap', { replace: true, state: 'bridge' })
      },
    },
    {
      ...{ id: 'exchange', name: t`Exchange`, marks: EXCHANGES },
      says: place.friendbot ? t`Only on Mainnet` : t`Cash out to your bank there`,
      ...(!place.friendbot && { onPress: pay }),
    },
  ]
  return (
    <Either
      out
      {...{ ways }}
      other={t`Add money`}
      onOther={() => go('/add', { replace: true, state: way() })}
    />
  )
}

const Either = ({
  ways,
  out,
  wrong,
  other,
  onOther,
}: {
  ways: Way[]
  out?: boolean
  wrong?: ReactNode
  other?: string | undefined
  onOther: () => void
}) => (
  <div className="ck">
    <Ways of={ways} {...(out && { out })} />
    <Foot {...{ wrong }}>
      {other && (
        <div className="pp-more">
          <TextButton onClick={onOther}>{other}</TextButton>
        </div>
      )}
    </Foot>
  </div>
)
