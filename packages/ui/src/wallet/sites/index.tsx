/**
 * Other sites: every one that's connected is a line towards this wallet's face, and all of them stop at the ring round it.
 * Only a yes opens the ring, for ten minutes. What can be done about one opens in the drawer over this page.
 */
import { t } from '@lingui/core/macro'
import { NETWORKS } from '@stillmine/core/config'
import { walletId } from '@stillmine/core/wallet'
import { short } from '@stillmine/core/words'
import { type ReactNode, useEffect, useState } from 'react'
import { useLocation, useParams } from 'wouter'
import { Tick } from '../../icons/bold-more.tsx'
import { ChevronDown } from '../../icons.tsx'
import { way } from '../above.ts'
import { useAroundWallet, useSaved, useWallet } from '../bindings.tsx'
import { Face } from '../face.tsx'
import { Title, useBack, useOpen, useReadTo, useWide } from '../frame.tsx'
import { Wrong } from '../pieces.tsx'
import { type Strand, Strands } from '../protection/strands.tsx'
import { Bar } from '../send/bar.tsx'
import { Bringing } from './bringing.tsx'
import { ahead } from './drawer.tsx'
import Inside from './inside.tsx'
import { SiteLogo } from './logo.tsx'
import { useOpenFor } from './parts.tsx'
import { type Place, placesOn, whoOf } from './places.ts'
import { siteName, useVisit } from './visit.tsx'
import '../swap/swap.css'
import '../send/send.css'
import '../settings/settings.css'
import '../protection/safety.css'
import './sites.css'

/** `top`: on a computer, the wallet's own first line. */
export default function Sites({ top }: { top?: ReactNode }) {
  const { id } = useParams<{ id?: string }>()
  const { extension } = useAroundWallet()
  return id && extension?.place === 'asks' ? <Alone id={id} /> : <All top={top} />
}

function All({ top }: { top: ReactNode }) {
  const { owner, name, network } = useSaved()
  const { sites } = useWallet()
  const page = useReadTo()
  const back = useBack('/settings')
  const open = useOpen()
  const [at, go] = useLocation()
  const wide = useWide()
  const visit = useVisit()
  const ring = useOpenFor()
  useEffect(ahead, [])
  const all = sites?.all
  const some = all?.some((s) => s.at === 'here')
  const more = placesOn(
    network,
    all?.map((s) => ('who' in s ? s.who : undefined)),
  )
  const goTo = (p: Place) => open('/sites/connect', { place: p.id })
  const lines = all?.flatMap((s): Strand[] => {
    const to = { onPress: () => open(`/sites/${s.id}`) }
    if (s.at === 'waiting' || s.at === 'asks') {
      const who = s.at === 'asks' ? s.who : undefined
      return [
        {
          ...{ id: s.id, is: 'none', mark: <SiteLogo of={who} />, logo: true, ...to },
          ...{ name: who ? siteName(who) : t`A site`, note: t`Not connected yet` },
        },
      ]
    }
    if (s.at !== 'here') return []
    const { yes } = sites ?? {}
    /** It has its yes, and the ring is open. */
    const goes = !!ring && yes?.site === s.id && !yes.end && !yes.no && !yes.stopped
    return [
      {
        ...{ id: s.id, is: goes ? 'on' : 'sees', mark: <SiteLogo of={s.who} />, logo: true, ...to },
        ...{
          name: siteName(s.who),
          note: s.asks.length ? t`Asks for something` : s.who.name || t`Connected`,
        },
      },
    ]
  })
  // Before the first one, the lines are for where they could go.
  const first = !!lines && !lines.length
  const strands = lines && [
    ...(first
      ? more.map(
          (p): Strand => ({
            ...{ id: p.id, is: 'none', mark: <SiteLogo of={whoOf(p)} />, logo: true },
            ...{ name: p.name, note: p.does(), onPress: () => goTo(p) },
          }),
        )
      : lines),
    ...(wide
      ? []
      : [
          {
            ...{ id: 'connect', is: 'none' as const, mark: null, name: t`Connect a site`, note: '' },
            onPress: () => open('/sites/connect'),
          },
        ]),
  ]
  const onSite = (id: string) => go(`/sites/${id}`, { state: { ...way(), from: at } })
  const brings = (
    <section className="st-box si-connect">
      <h2>{t`Connect a site`}</h2>
      <Bringing onSite={onSite} first />
    </section>
  )
  return (
    <main className="sc sw st sf si-page" ref={page}>
      {wide ? <header className="sc-top sw-top">{top}</header> : <Bar title={t`Other sites`} onBack={back} />}
      <div className="sw-main">
        {wide && (
          <div className="sw-title">
            <Title className="">{t`Other sites`}</Title>
            {network === 'testnet' && <span>{t`Testnet`}</span>}
          </div>
        )}
        <div className="st-both sf-both">
          <section className="sf-stand">
            <div className="sf-says" role="status">
              <h2>{visit ? visit.title : some ? t`They see your address` : t`Use it on other sites`}</h2>
              <p>
                {visit
                  ? visit.text
                  : some
                    ? t`They get nothing you don’t approve here.`
                    : t`Swap, lend or vote there, and approve it here.`}
              </p>
              {visit && typeof visit.go === 'function' && (
                <button
                  type="button"
                  className="sf-too si-shut"
                  disabled={visit.busy}
                  aria-busy={visit.busy}
                  onClick={visit.go}
                >
                  {visit.does}
                </button>
              )}
            </div>
            <Wrong>{sites?.silent && t`Couldn’t reach our server. We keep trying.`}</Wrong>
            <Strands {...{ owner, name, ring }} of={strands} />
            {!!lines?.length && !!more.length && (
              <div className="si-more">
                <h3>{t`More places`}</h3>
                <ul>
                  {more.map((p) => (
                    <li key={p.id}>
                      <button type="button" onClick={() => goTo(p)}>
                        <SiteLogo of={whoOf(p)} size={52} />
                        <b>{p.name}</b>
                        <small>{p.does()}</small>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
          {wide && <div className="st-all">{brings}</div>}
        </div>
      </div>
    </main>
  )
}

/** In the window that a site's request opens, there's nothing under it. Above it is the wallet it's about. */
function Alone({ id }: { id: string }) {
  const { wallet } = useAroundWallet()
  const { wallets, sites } = useWallet()
  const { owner, name, id: mine, place } = useSaved()
  const [, go] = useLocation()
  const [held, hold] = useState(false)
  const [picks, setPicks] = useState(false)
  const mixed = wallets.some((w) => w.network !== wallets[0]?.network)
  // Once it's connected, it's with this one.
  const can = !held && wallets.length > 1 && sites?.all?.find((s) => s.id === id)?.at === 'asks'
  const its = (
    <>
      <Face of={owner} name={name} size={30} />
      <b>{name}</b>
    </>
  )
  return (
    <main className="sc sw sf si-alone">
      <header className="sc-top">
        {can ? (
          <button type="button" aria-expanded={picks} onClick={() => setPicks(!picks)}>
            {its}
            <ChevronDown size={18} />
          </button>
        ) : (
          <span>{its}</span>
        )}
        {place.id === 'testnet' && <small>{t`Testnet`}</small>}
      </header>
      {can && picks ? (
        <div className="ck">
          <h1>{t`Which wallet?`}</h1>
          <ul className="sf-list">
            {wallets.map((w) => {
              const is = walletId(w) === mine
              return (
                <li key={walletId(w)}>
                  <button
                    type="button"
                    className="sf-row"
                    aria-current={is || undefined}
                    // What they pick for a site is for that site, and not for the rest of the wallet.
                    onClick={() => [setPicks(false), !is && void wallet.pick(w, { once: true })]}
                  >
                    <Face of={w.owner} name={w.name} size={44} />
                    <span className="pk-what">
                      <b>{w.name}</b>
                      <small>
                        {mixed ? `${NETWORKS[w.network].name} · ${short(w.owner)}` : short(w.owner)}
                      </small>
                    </span>
                    {is && <Tick size={20} />}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      ) : (
        <Inside {...{ id, hold }} leave={() => go('/')} to={(path) => go(path, { replace: true })} />
      )}
    </main>
  )
}
