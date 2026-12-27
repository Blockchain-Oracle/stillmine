/** Which of their wallets has the dollars: one in this browser, or one on a phone. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { OTHERS } from '@stillmine/core/config'
import { FIRST } from '@stillmine/core/config/others'
import { either } from '@stillmine/core/say'
import type { PhoneApp } from '@stillmine/core/server'
import { type ReactNode, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { ChevronRight } from '../../icons.tsx'
import { Button, Spinner } from '../../parts.tsx'
import { useAroundWallet, useHome, useSaved } from '../bindings.tsx'
import { AppRow, MoreRow, Scan, Stuck } from '../connect.tsx'
import { inHand } from '../device.ts'
import { Title } from '../frame.tsx'
import { site } from '../link.ts'
import { CopyButton, Letter, Waiting, Wrong } from '../pieces.tsx'
import { Own } from '../protection/own.tsx'
import { writeFlow } from './flow.ts'
import { opens, type Their, useHere } from './here.ts'
import { useApps, usePhoneThere } from './phone.ts'
import { whyNot } from './says.ts'

const TheirMark = ({ of: w }: { of: Their }) =>
  w.picture ? <img className="sc-logo" src={w.picture} alt="" /> : <Letter of={w.name} />

const reaches = (w: Their) => {
  if (w.sol) return OTHERS.solana.name
  const [one = '', two = ''] = FIRST.filter((p) => p !== 'solana').map((p) => OTHERS[p].name)
  return t`${one}, ${two} and more`
}

export function WhichWallet() {
  const { extension, site: isSite } = useAroundWallet()
  const { id, network } = useSaved()
  const [, go] = useLocation()
  const { data: home } = useHome()
  const here = useHere()
  const apps = useApps()
  const [open, setOpen] = useState<string>()
  const [problem, setProblem] = useState<string>()
  const [others, setOthers] = useState(false)
  const [asked, setAsked] = useState<{ app: PhoneApp; nos?: number }>()
  const press = useRef(0)

  const hand = inHand()
  const closed = !!home && !home.opened
  /** With no wallet in a computer's browser, a phone is the only way there is. */
  const scans = !hand && !!apps?.length && (others || here?.length === 0)
  const phone = usePhoneThere(!closed && !!apps?.length && (hand || scans), (their, at) => {
    press.current++
    writeFlow(id, { their, at, from: undefined })
    go('/add/from/amount')
  })
  const waits = asked?.nos === phone.nos ? asked?.app : undefined

  const connect = async (their: Their) => {
    press.current++
    const mine = press.current
    setOpen(their.id)
    setProblem(undefined)
    try {
      const at = await opens(network, their)
      if (press.current !== mine) return
      writeFlow(id, { their, at, from: undefined })
      go('/add/from/amount')
    } catch (e) {
      if (press.current !== mine) return
      setProblem(whyNot(e, their.name))
      setOpen(undefined)
    }
  }
  const back = () => (others ? setOthers(false) : go('/add'))
  if (closed)
    return (
      <Own step="closed" onBack={back}>
        <Title className="sc-title">{t`This wallet needs some XLM first`}</Title>
        <p className="sc-say">
          {t`Stellar opens an address with a few XLM. After that, dollars can come over from anywhere.`}
        </p>
        <div className="sc-foot">
          <Button onClick={back}>{t`Get some XLM`}</Button>
        </div>
      </Own>
    )

  const name = asked?.app.name ?? t`your wallet`
  const trouble = phone.silent
    ? t`No answer from our server. Trying again.`
    : phone.nos && !waits
      ? t`You said no in ${name}. Nothing was sent.`
      : problem
  if (scans)
    return (
      <Own step="scan" onBack={back}>
        <Title className="sc-title sc-middle">{t`Scan this with your wallet`}</Title>
        <Scan
          uri={phone.uri}
          wallets={either([
            ...apps
              .filter((a) => a.known)
              .slice(0, 2)
              .map((a) => a.name),
            t`another wallet`,
          ])}
          trouble={trouble}
        >
          {/* An extension can't ask another one. Our website can. */}
          {extension && (
            <a href={`${site}/app/add/from`} target="_blank" rel="noreferrer" className="wl-text">
              {t`My wallet is in this browser`}
            </a>
          )}
        </Scan>
      </Own>
    )
  if (here?.length === 0 && apps?.length === 0)
    return (
      <Own step="none" onBack={back}>
        <Title className="sc-title">{t`No wallet for other networks here`}</Title>
        <p className="sc-say">
          {!isSite
            ? t`Couldn’t look for one. Try again.`
            : hand
              ? t`Open this page in the browser inside your wallet’s app.`
              : t`Open this page in the browser that has yours.`}
        </p>
        <div className="sc-foot">
          <Button quiet onClick={back}>{t`Go back`}</Button>
        </div>
      </Own>
    )
  /** Nothing is shown that can't be pressed yet. */
  const ready = here && apps && (!hand || !apps.length || phone.uri)
  /** In the browser inside a wallet's app, that wallet comes first and the rest are one press away. */
  const inside = !!here?.length
  const first = (a: PhoneApp) => !!a.known && !inside
  const shown = hand && apps ? apps.filter((a) => first(a) !== others) : []
  let says: ReactNode = t`We only see its address and what’s there. Nothing moves until you say yes in it.`
  if (others)
    says = <Trans>Yours isn’t here? Copy the link, and paste it where your wallet scans codes.</Trans>
  return (
    <Own step={others ? 'others' : 'which'} onBack={back}>
      <Title className="sc-title">{others ? t`Another wallet` : t`Which wallet has it?`}</Title>
      <div className="sc-first">{trouble ? <Wrong>{trouble}</Wrong> : <p className="sc-say">{says}</p>}</div>
      {ready ? (
        <ul className="sc-list">
          {!others &&
            here.map((w) => (
              <li key={w.id}>
                <button type="button" className="sc-row" disabled={!!open} onClick={() => void connect(w)}>
                  <TheirMark of={w} />
                  <span className="sc-what">
                    <b>{w.name}</b>
                    {open === w.id ? (
                      <small role="status">{t`Open now. Say yes there.`}</small>
                    ) : (
                      // It's in the list twice, and each time it leads to other money.
                      here.some((x) => x !== w && x.name === w.name) && <small>{reaches(w)}</small>
                    )}
                  </span>
                  {open === w.id ? <Spinner size={20} /> : <ChevronRight size={22} />}
                </button>
              </li>
            ))}
          {shown.map((app) => (
            <AppRow
              key={app.id}
              {...{ app, uri: phone.uri }}
              waits={waits?.id === app.id}
              onOpen={() => {
                setProblem(undefined)
                setAsked({ app, nos: phone.nos })
              }}
            />
          ))}
          {!others && !!apps.length && (
            <MoreRow
              disabled={!!open}
              onClick={() => {
                setAsked(undefined)
                setOthers(true)
              }}
            />
          )}
        </ul>
      ) : (
        <Waiting label={t`Looking for wallets`} of={[96, 124]} />
      )}
      {open && (
        <Stuck
          key={open}
          onStop={() => {
            press.current++
            setOpen(undefined)
          }}
        />
      )}
      {others && phone.uri && (
        <div className="sc-foot">
          <CopyButton link text={phone.uri} />
        </div>
      )}
    </Own>
  )
}
