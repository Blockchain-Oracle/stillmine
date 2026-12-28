/**
 * Safety: what opens this wallet, as a picture. Every key is a line into its face, and the address's old key is the one
 * that's cut. What can be done about it stands beside it. One chunk, because all of it needs Stellar's library.
 */
import { t } from '@lingui/core/macro'
import { FIX, STANDS } from '@stillmine/core/words'
import { type ReactNode, useEffect } from 'react'
import { Redirect, useLocation, useParams } from 'wouter'
import { useAround } from '../../data.tsx'
import { Page } from '../../icons/bold.tsx'
import { Devices } from '../../icons/bold-find.tsx'
import { Lost, Out, Again as Renew } from '../../icons/bold-safe.tsx'
import { Key } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { way } from '../above.ts'
import { useStanding } from '../balance.tsx'
import { useAroundWallet, useHealth, useHome, useSaved, useWallet } from '../bindings.tsx'
import { Title, useBack, useOpen, useReadTo, useWhileHere, useWide } from '../frame.tsx'
import { OldKey, One, useTurnOff } from '../need.tsx'
import { usePasskey } from '../outside.tsx'
import { Again, offline, Wrong } from '../pieces.tsx'
import { Bar } from '../send/bar.tsx'
import { Portrait } from '../send/portrait.tsx'
import { Row } from '../settings/row.tsx'
import { useOurs, useVisit } from '../sites/visit.tsx'
import { Foot } from '../swap/deal.tsx'
import { CoinPage } from './coin.tsx'
import { ahead, CHANGE } from './drawer.tsx'
import { Gone } from './gone.tsx'
import { ranked, useKeys } from './keys.ts'
import { LeavePage } from './leave.tsx'
import { useSure } from './own.tsx'
import { healing, on, onlyA, trouble } from './says.ts'
import { markOf, type Strand, Strands } from './strands.tsx'
import { WordsPage } from './words.tsx'
import '../swap/swap.css'
import '../send/send.css'
import '../settings/settings.css'
import './safety.css'

/** `asked`: Home's question about a backup, which can be put off. `top`: on a computer, the wallet's own first line. */
export default function Protection({ asked, top }: { asked?: boolean; top?: ReactNode }) {
  const { change } = useWallet()
  const { page } = useParams<{ page?: string }>()
  const [at, go] = useLocation()
  // It goes on in the drawer, over this page. A coin has one of its own.
  const to = change && (onlyA('coin', change) ? '/protection/coin' : CHANGE)
  const goes = !!to && at !== to
  useEffect(() => {
    if (goes) go(to, { replace: true, state: way() })
  }, [goes, to, go])
  if (asked) return <WordsPage asked />
  switch (page) {
    case undefined:
    case 'devices':
      return <Safety top={top} />
    case 'words':
      return <WordsPage />
    case 'coin':
      return <CoinPage />
    case 'leave':
      return <LeavePage />
    default:
      return <Redirect to="/protection" replace />
  }
}

function Safety({ top }: { top: ReactNode }) {
  const { wallet } = useAroundWallet()
  const saved = useSaved()
  const { owner, name, network } = saved
  const { online } = useAround()
  const { data: home } = useHome()
  const { data: h, isError, isFetching, refetch } = useHealth()
  const { all } = useKeys()
  const { busy, problem, ask } = usePasskey()
  const here = useWhileHere()
  const turnOff = useTurnOff()
  const page = useReadTo()
  const back = useBack('/')
  const open = useOpen()
  const wide = useWide()
  const visit = useVisit()
  const ours = useOurs()
  const [seal, stands] = useStanding(false)
  const sure = useSure()
  useEffect(ahead, [])
  // Opened from this device, it's closed without a passkey, and has a row of its own.
  const stuck = !!useWallet().sites?.visit?.stuck && !!h?.visit
  const wrong = ours && !stuck ? undefined : trouble(h, stuck)
  const cut = !!h && !h.keys.includes(saved.key)
  const frame = (inside: ReactNode) => (
    <main className="sc sw st sf" ref={page}>
      {wide ? <header className="sc-top sw-top">{top}</header> : <Bar title={t`Safety`} onBack={back} />}
      <div className="sw-main">
        {wide && (
          <div className="sw-title">
            <Title className="">{t`Safety`}</Title>
            {network === 'testnet' && <span>{t`Testnet`}</span>}
          </div>
        )}
        {inside}
      </div>
    </main>
  )

  if (h?.stands === 'left' || cut)
    return frame(
      <div className="sf-gone">
        <Portrait of={owner} name={name} size={104} />
        <div className="sf-says">
          <h2>{cut ? t`This device was removed` : STANDS.left.title}</h2>
          <p>{cut ? FIX['key-removed'] : `${STANDS.left.fix}.`}</p>
        </div>
        <Foot>
          {cut ? (
            <Gone />
          ) : (
            <Button onClick={() => void wallet.forgetWallet()}>{t`Forget it on this device`}</Button>
          )}
        </Foot>
      </div>,
    )

  const sets = all?.filter((k) => k.is === 'words').length ?? 0
  const keys = ranked(all)?.map((k): Strand => {
    const Of = markOf(k)
    const old = k.is === 'words' && sets > 1
    return {
      ...{ id: k.key, is: 'on', mark: <Of size={20} />, name: k.name, tag: k.tag },
      note: old ? t`Old ones still work` : k.note,
      onPress: () => open(old ? '/protection/words' : `/protection/key/${encodeURIComponent(k.key)}`),
    }
  })
  const strands = keys && [
    ...keys,
    ...(sets
      ? []
      : [
          {
            ...{ id: 'words', is: 'none' as const, mark: <Page size={20} />, name: t`Backup words` },
            note: saved.words ? t`Not known on this device` : t`Not saved yet`,
            onPress: () => open('/protection/words'),
          },
        ]),
    ...(home?.opened
      ? [
          {
            ...{ id: 'old', is: home.oldKey ? ('open' as const) : ('off' as const), mark: <Key size={20} /> },
            ...{ name: t`The old Stellar key`, note: home.oldKey ? t`Still on` : t`Off for good` },
            onPress: () => open('/protection/old'),
          },
        ]
      : []),
  ]
  /** Said only while nothing on this page says otherwise. */
  const safe = !!home && !!seal && !home.oldKey && sure && !visit && !wrong
  return frame(
    <div className="st-both sf-both">
      <section className="sf-stand">
        <div className="sf-says">
          <h2>{stands || '\u00a0'}</h2>
          {(safe || !home || !h) && <p>{safe ? t`Only these open it` : '\u00a0'}</p>}
        </div>
        {home?.oldKey && !wrong ? (
          <OldKey onPress={turnOff} />
        ) : (
          wrong &&
          h && (
            <One
              of={{
                ...{ id: h.stands, title: wrong.title, text: wrong.fix, busy: !!busy || !online },
                go: () => void ask('change', () => wallet.change(healing(h), here())),
              }}
            />
          )
        )}
        {visit && !stuck && <One of={visit} />}
        <Wrong>{online ? problem : offline()}</Wrong>
        {isError && online && (
          <Again busy={isFetching} onClick={() => void refetch()}>{t`Couldn’t check on Stellar.`}</Again>
        )}
        <Strands {...{ owner, name }} of={strands} />
      </section>
      <div className="st-all">
        <div className="st-box">
          <ul>
            <Row Mark={Devices} name={t`Add a device`} to="/protection/add" />
            <Row Mark={Lost} name={t`I lost a device`} to="/protection/lost" />
          </ul>
        </div>
        <div className="st-box">
          <ul>
            <Row
              Mark={Renew}
              name={t`Renewals`}
              to="/protection/renewals"
              end={
                h &&
                (h.stands === 'renews' && !h.added
                  ? t`Needs you`
                  : h.ends
                    ? t`By itself, ${on(h.ends)}`
                    : t`By itself`)
              }
            />
          </ul>
        </div>
        <div className="st-box">
          <ul>
            <Row Mark={Out} name={t`Leave Stillmine`} to="/protection/leave" />
          </ul>
        </div>
      </div>
    </div>,
  )
}
