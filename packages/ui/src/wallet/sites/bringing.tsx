/** A site's code, pasted or scanned. It goes on by itself once there's one. The same in the drawer and on the page. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { brokenCode, siteCode } from '@stillmine/core/sites/code'
import { Suspense, useEffect, useRef, useState } from 'react'
import { useAround } from '../../data.tsx'
import { Scan } from '../../icons/bold.tsx'
import { Close } from '../../icons/bold-more.tsx'
import { LinkExternal } from '../../icons/few.tsx'
import { Link } from '../../icons.tsx'
import walletConnect from '../../logos/walletconnect.svg'
import { Button, ButtonLink } from '../../parts.tsx'
import { useAroundWallet, useCamera, useSaved } from '../bindings.tsx'
import { useKept, useWhileHere } from '../frame.tsx'
import { later } from '../later.tsx'
import { offline } from '../pieces-more.tsx'
import { Ringed } from '../protection/strands.tsx'
import { Foot } from '../swap/deal.tsx'
import { Reaching } from './logo.tsx'
import { placeOf, whoOf } from './places.ts'

const Camera = later(() => import('../scan.tsx').then((m) => m.default))
type Trouble = 'old' | 'full' | 'away' | 'broken' | 'other'

/** The button to look for on the other site, with its real mark. */
const WalletConnect = () => (
  <b className="si-wc">
    <img src={walletConnect} alt="" />
    WalletConnect
  </b>
)

export function Bringing({ onSite, first }: { onSite: (id: string) => void; first?: boolean }) {
  const { wallet, extension } = useAroundWallet()
  const { owner, name, network } = useSaved()
  /** They pressed one we know, so its page is one press away. */
  const [chosen] = useKept('place', '')
  const place = first ? undefined : placeOf(network, chosen)
  const camera = useCamera()
  useEffect(() => void (camera && Camera.load().catch(() => undefined)), [camera])
  const { online } = useAround()
  const here = useWhileHere()
  const field = useRef<HTMLInputElement>(null)
  /** Scanned somewhere else in the wallet. */
  const [given, forget] = useKept('code', '')
  const [typed, setTyped] = useState(given)
  const [scanning, setScanning] = useState(false)
  const [is, setIs] = useState<'busy' | Trouble>()
  const code = siteCode(typed)
  const busy = is === 'busy'

  const connect = async (link: string) => {
    const page = here()
    setIs('busy')
    const r = await wallet.connectSite(link).catch(() => 'away' as const)
    if (page.aborted) return
    forget('')
    if (typeof r === 'string') return setIs(r)
    setTyped('')
    setIs(undefined)
    onSite(r.site)
  }
  /** `whole`: it was pasted or scanned, so there's no more of it to come. */
  const take = (text: string, whole?: boolean) => {
    setTyped(text)
    const link = siteCode(text)
    if (link) return void connect(link)
    setIs(brokenCode(text) ? 'broken' : whole && text ? 'other' : undefined)
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, for the code this was opened with
  useEffect(() => {
    if (code) void connect(code)
    else if (!first && matchMedia('(hover: hover)').matches) field.current?.focus()
  }, [])

  if (scanning)
    return (
      <div className="ck">
        <Suspense>
          <Camera
            code
            onClose={() => setScanning(false)}
            onFound={(text) => {
              setScanning(false)
              take(text, true)
            }}
          />
        </Suspense>
      </div>
    )
  const says: Record<Trouble, string> = {
    old: t`This code has run out. Get a new one on the site.`,
    full: t`Too many sites are being connected right now. Try again in a few minutes.`,
    away: t`Couldn’t reach our server. Try again.`,
    broken: t`Part of this code is missing. Copy it again on the site.`,
    other: t`This isn’t a code for connecting. The site’s one starts with “wc:”.`,
  }
  return (
    <form
      className="ck si-brings"
      onSubmit={(e) => {
        e.preventDefault()
        if (code) void connect(code)
        else if (typed) setIs(brokenCode(typed) ? 'broken' : 'other')
      }}
    >
      {place && (
        <Reaching
          is="asks"
          who={whoOf(place)}
          to={<Ringed {...{ owner, name }} size={88} open={0} at={180} />}
        />
      )}
      <p className="si-how">
        {extension ? (
          <Trans>
            On the site, press Connect and pick Stillmine. If it isn’t there, pick <WalletConnect /> and bring
            its code here.
          </Trans>
        ) : (
          <Trans>
            On the site, press Connect and pick <WalletConnect />. Then bring its code here.
          </Trans>
        )}
      </p>
      <label className="pk-find">
        <Link size={20} />
        <input
          ref={field}
          // Nobody reads a code. Its start is enough to see that it's there.
          value={code ? `${code.slice(0, 14)}…` : typed}
          readOnly={busy}
          onChange={(e) => take(e.target.value)}
          placeholder={t`The site’s code`}
          aria-label={t`The site’s code`}
          aria-invalid={!!is && !busy}
          enterKeyHint="go"
          dir={typed ? 'ltr' : undefined}
          {...{ spellCheck: false, autoComplete: 'off', autoCapitalize: 'none', autoCorrect: 'off' }}
        />
        {typed ? (
          !busy && (
            <button type="button" aria-label={t`Clear`} onClick={() => [take(''), field.current?.focus()]}>
              <Close size={16} />
            </button>
          )
        ) : (
          <>
            {'clipboard' in navigator && 'readText' in navigator.clipboard && (
              <button
                type="button"
                className="ms-paste"
                onClick={async () => {
                  const text = await navigator.clipboard.readText().catch(() => '')
                  if (text) take(text.trim(), true)
                  else field.current?.focus()
                }}
              >
                {t`Paste`}
              </button>
            )}
            {camera && (
              <button
                type="button"
                className="si-scan"
                aria-label={t`Scan a code`}
                onClick={() => setScanning(true)}
              >
                <Scan size={20} />
              </button>
            )}
          </>
        )}
      </label>
      <Foot wrong={!online ? offline() : is && !busy && says[is]}>
        {place && !typed ? (
          <ButtonLink href={`https://${place.host}`} away>
            {t`Open ${place.name}`} <LinkExternal size={20} />
          </ButtonLink>
        ) : (
          <Button type="submit" busy={busy} disabled={!typed || !online}>
            {t`Connect`}
          </Button>
        )}
      </Foot>
    </form>
  )
}
