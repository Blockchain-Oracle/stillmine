/** For somebody who has a wallet already. One drawer over the first page, whichever kind of wallet it is. */
import { t } from '@lingui/core/macro'
import { DOCS } from '@stillmine/core/config'
import type { PasskeyProblem } from '@stillmine/core/keys/passkey'
import type { Asked } from '@stillmine/core/words'
import type { ReactNode } from 'react'
import { useLocation } from 'wouter'
import { Pencil, Purse } from '../../icons/bold-more.tsx'
import { Laptop, Phone } from '../../icons/more.tsx'
import { ChevronRight, FaceId } from '../../icons.tsx'
import { ButtonLink, Spinner } from '../../parts.tsx'
import { useAroundWallet, useNetwork } from '../bindings.tsx'
import { TheirLogo } from '../connect.tsx'
import { inHand } from '../device.ts'
import { site } from '../link.ts'
import { Wrong } from '../pieces-more.tsx'
import { Sheet, type Shown } from '../sheet.tsx'
import { Connect, usePhoneApps } from './connect.tsx'

/** Every page of this drawer. The first page, or the locked one, stays under it. */
const PAGES = ['/have', '/connect', '/connect/phone', '/words', '/device']
export const isHave = (at: string) => PAGES.includes(at)

/** A way in: what it is, and what it needs. */
const Way = ({
  mark,
  name,
  says,
  busy,
  logos,
  ...p
}: {
  mark: ReactNode
  /** Whose wallets it's for. */
  logos?: ReactNode
  name: string
  says: string
  busy?: boolean
  disabled?: boolean
  onClick?: () => void
  href?: string
}) => {
  const inside = (
    <>
      <span className="hv-mark">{mark}</span>
      <span className="hv-what">
        <b>{name}</b>
        <small>{says}</small>
      </span>
      {logos && <span className="hv-logos">{logos}</span>}
      {busy ? <Spinner size={20} /> : <ChevronRight size={22} />}
    </>
  )
  const { href, ...button } = p
  return (
    <li>
      {href ? (
        <a className="hv-way" href={href} target="_blank" rel="noreferrer">
          {inside}
        </a>
      ) : (
        <button type="button" className="hv-way" {...button}>
          {inside}
        </button>
      )}
    </li>
  )
}

export function Have({
  at,
  busy,
  problem,
  ask,
  say,
  never,
  locked,
}: {
  at: string
  busy: Asked | undefined
  problem: string | undefined
  ask: (asked: Asked, work: () => Promise<unknown>) => Promise<PasskeyProblem | undefined>
  say: (problem: string | undefined) => void
  /** This browser can't make a passkey, so nothing that ends in one is offered. */
  never?: boolean
  /** There's a wallet behind this, and it's shut. */
  locked?: boolean
}) {
  const { wallet, site: web, extension } = useAroundWallet()
  const network = useNetwork()
  const [, go] = useLocation()
  const known = (usePhoneApps(web && isHave(at)).data ?? []).filter((a) => a.known).slice(0, 2)
  const back = () => [say(undefined), go('/have')]
  const typed = () => {
    if (web) return go('/words')
    if (extension && extension.place !== 'tab') return extension.tab('/bring')
    void (locked ? wallet.startOver() : Promise.resolve()).then(() => go('/bring'))
  }
  // Two that everybody knows and the one our wallet is made for, with the logos they know them by.
  const theirs = [...known, { id: 'varial', name: 'Varial' }]

  const first: Shown = {
    name: locked ? t`Another way in` : t`I have a wallet`,
    view: 'have',
    children: (
      <div className="hv">
        <Wrong>{problem}</Wrong>
        <ul>
          <Way
            mark={<Purse size={22} />}
            logos={web && theirs.map((w) => <TheirLogo key={w.id} of={w} />)}
            name={t`Connect my wallet`}
            says={web ? t`We only see its address` : t`On our website, next to its extension`}
            disabled={!!busy || !!never}
            {...(web ? { onClick: () => go('/connect') } : { href: `${site}/app/connect` })}
          />
          <Way
            mark={<FaceId size={22} />}
            name={locked ? t`Another passkey` : t`Open it with my passkey`}
            says={t`A Stillmine wallet from before`}
            busy={busy === 'open'}
            disabled={!!busy}
            onClick={() =>
              void ask('open', async () => {
                const is = await wallet.open(network)
                if (is === 'open') go('/', { replace: true })
                if (is === 'none') say(t`That passkey has no Stillmine wallet.`)
                if (is === 'unfinished') say(t`That wallet was never finished. Finish it where you started.`)
              })
            }
          />
          <Way
            mark={<Pencil size={22} />}
            name={t`Type my words`}
            says={web ? t`Only in our browser extension` : t`Backup words, or an old wallet’s`}
            disabled={!!busy || (!!never && !web)}
            onClick={typed}
          />
          <Way
            mark={inHand() ? <Laptop size={22} /> : <Phone size={22} />}
            name={t`It’s on my other device`}
            says={t`Open its code here`}
            disabled={!!busy || !!never}
            onClick={() => [say(undefined), go('/device')]}
          />
        </ul>
      </div>
    ),
  }
  const words: Shown = {
    name: t`Not on a website`,
    view: 'words',
    onBack: back,
    children: (
      <div className="ck">
        <p className="hv-says">
          {t`Scams copy websites to steal words. So yours are only typed in Stillmine’s browser extension, on a computer.`}
        </p>
        <p className="hv-says">
          {t`Does any device still have your passkey? That opens your wallet without them.`}
        </p>
        <ButtonLink href={`${DOCS}/use/extension`} away>
          {t`Get the extension`}
        </ButtonLink>
      </div>
    ),
  }
  const device: Shown = {
    name: t`From my other device`,
    view: 'device',
    onBack: back,
    children: (
      <div className="ck">
        <ol className="hv-steps">
          <li>{t`On that device, open Settings, then Safety.`}</li>
          <li>{t`Press Add a device. It shows a code.`}</li>
          <li>
            {inHand()
              ? t`Point this phone’s camera at it, and open what it finds.`
              : t`Copy its link, and open it in this browser.`}
          </li>
        </ol>
      </div>
    ),
  }
  const connect = Connect({ at, on: web && at.startsWith('/connect'), onBack: back })
  const shown = !isHave(at)
    ? undefined
    : at === '/words'
      ? words
      : at === '/device'
        ? device
        : at.startsWith('/connect') && web
          ? connect
          : first
  return (
    <Sheet {...(shown && { of: shown })} stays={busy === 'open'} onClose={() => [say(undefined), go('/')]} />
  )
}
