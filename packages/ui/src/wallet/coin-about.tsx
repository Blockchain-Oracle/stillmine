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
import { Tick } from '../icons/bold-more.tsx'
import { Copy, LinkExternal } from '../icons.tsx'
import { useAroundWallet, useHide, useMaker, usePool, useSaved, useWallet } from './bindings.tsx'
import { useFound } from './coin-asks.ts'
import { DID } from './earn/words.ts'
import { useOpen } from './frame.tsx'
import { addressOf, brief, codeOf, exact, useCopy, Whole } from './pieces.tsx'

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

/** Anyone can give a coin any name, so who made it is what tells the real one. All of it opens in the row. */
function Maker({ id, issuer, unlisted }: { id: string; issuer: string; unlisted: boolean }) {
  const { network } = useSaved()
  const by = useMaker()({ id, issuer })
  const [open, setOpen] = useState(false)
  const { copy, is } = useCopy()
  const { data } = useFound(id, open)
  const freezes = data?.find((c) => c.id === id)?.freezes
  return (
    <li>
      <button type="button" className="cn-line" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{t`Made by`}</span>
        <b>{by === short(issuer) && unlisted ? t`Nobody we know` : by}</b>
        <Caret size={16} />
      </button>
      <div className="pk-fold" data-open={open || undefined} inert={!open}>
        <div>
          <div className="cn-maker">
            <Whole of={issuer} />
            {freezes && <p>{t`It can freeze this coin, or take it back.`}</p>}
            <div>
              <button type="button" onClick={() => void copy(issuer)}>
                {is === 'copied' ? <Tick size={16} /> : <Copy size={16} />}
                <span role="status">
                  {is === 'copied' ? t`Copied` : is === 'refused' ? t`Couldn’t copy` : t`Copy address`}
                </span>
              </button>
              <a href={addressOf(network, issuer)} target="_blank" rel="noreferrer">
                {t`Public record`} <LinkExternal size={16} />
              </a>
            </div>
          </div>
        </div>
      </div>
    </li>
  )
}
