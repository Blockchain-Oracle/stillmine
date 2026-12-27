/** What there is to know about a coin: how much of it can be used, who made it, and whether Home shows it. */
import { plural, t } from '@lingui/core/macro'
import { inNetwork } from '@stillmine/core/prefs'
import { type Held, pooled } from '@stillmine/core/read/holdings'
import type { Home } from '@stillmine/core/read/home'
import { ltr } from '@stillmine/core/say'
import { ago, short } from '@stillmine/core/words'
import { type ReactNode, useState } from 'react'
import { useAround } from '../data.tsx'
import { Caret } from '../icons/bold.tsx'
import { useAroundWallet, useHide, useMaker, usePool, useSaved, useWallet } from './bindings.tsx'
import { useFound } from './coin-asks.ts'
import { DID } from './earn/words.ts'
import { useOpen } from './frame.tsx'
import { MadeBy } from './made-by.tsx'
import { brief, codeOf, exact } from './pieces.tsx'

const HOUR = 3_600_000

export function About({
  id,
  issuer,
  unlisted,
  of: h,
  home,
}: {
  id: string
  issuer: string | undefined
  /** On none of the lists that big wallets share. */
  unlisted: boolean
  /** Missing for one they don't have. */
  of: Held | undefined
  home: Home
}) {
  const { now } = useAround()
  const { wallet } = useAroundWallet()
  const { network } = useSaved()
  const { prefs } = useWallet()
  const hide = useHide()
  const open = useOpen()
  const pool = usePool().data
  const code = codeOf(id)
  const many = (units: bigint) => ltr(`${hide(exact(units))}\u00a0${code}`)
  const price = home.prices[id]
  const kept = h ? h.units - h.free - h.leaving : 0n
  const mark = inNetwork(network, id)
  const hidden = prefs.hiddenCoins.includes(mark)
  const there = pooled(pool?.mine, home.prices).filter((p) => p.id === id)
  const rows = [
    h && h.going > 0n && (
      <Line key="going" name={t`On its way out`}>
        {many(h.going)}
      </Line>
    ),
    h && kept > 0n && (
      <Line key="free" name={t`You can send`} under={t`${many(kept)} stays to keep the wallet working`}>
        {many(h.free)}
      </Line>
    ),
    ...there.map((p) => (
      <li key={p.as}>
        <button type="button" className="cn-line" onClick={() => open('/earn')}>
          <span>{p.as === 'lent' ? DID.lend : p.as === 'down' ? DID['put-down'] : DID.borrow}</span>
          <b>{ltr(`${hide(brief(String(Number(p.units) / 1e7)))}\u00a0${code}`)}</b>
          <Caret size={16} data-on />
        </button>
      </li>
    )),
    price?.at !== undefined && now - price.at > HOUR && (
      <Line key="traded" name={t`Last traded`}>
        {now - price.at < 48 * HOUR
          ? plural(Math.round((now - price.at) / HOUR), { one: '# hour ago', other: '# hours ago' })
          : ago(price.at, now)}
      </Line>
    ),
    issuer && <Maker key="maker" {...{ id, issuer, unlisted }} />,
    h && id !== 'native' && (
      <li key="home">
        <button
          type="button"
          role="switch"
          aria-checked={!hidden}
          className="cn-line"
          onClick={() =>
            void wallet.prefer((p) => ({
              hiddenCoins: hidden ? p.hiddenCoins.filter((c) => c !== mark) : [...p.hiddenCoins, mark],
            }))
          }
        >
          <span>{t`Show on Home`}</span>
          <i className="sc-toggle" />
        </button>
      </li>
    ),
  ].filter(Boolean)
  if (!rows.length) return null
  return (
    <section>
      <div className="cn-head">
        <h2>{t`About ${code}`}</h2>
      </div>
      <ul className="cn-about">{rows}</ul>
    </section>
  )
}

const Line = ({ name, under, children }: { name: string; under?: string; children: ReactNode }) => (
  <li className="cn-line">
    <span>
      {name}
      {under && <small>{under}</small>}
    </span>
    <b>{children}</b>
  </li>
)

/** Anyone can give a coin any name, so who made it is what tells the real one. */
function Maker({ id, issuer, unlisted }: { id: string; issuer: string; unlisted: boolean }) {
  const by = useMaker()({ id, issuer })
  const [open, setOpen] = useState(false)
  const { data } = useFound(id, open)
  const freezes = data?.find((c) => c.id === id)?.freezes
  return (
    <MadeBy
      name={t`Made by`}
      by={by === short(issuer) && unlisted ? t`Nobody we know` : by}
      of={issuer}
      open={open}
      onOpen={setOpen}
    >
      {freezes && <p>{t`It can freeze this coin, or take it back.`}</p>}
    </MadeBy>
  )
}
