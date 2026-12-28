/** A site's code, pasted or scanned. It goes on by itself once there's one. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { brokenCode, siteCode } from '@stillmine/core/sites/code'
import { Suspense, useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../../data.tsx'
import { QrCode } from '../../../icons.tsx'
import { Button } from '../../../parts.tsx'
import { useAroundWallet, useCamera } from '../../bindings.tsx'
import { Title, useBack, useKept, useWhileHere } from '../../frame.tsx'
import { later } from '../../later.tsx'
import { copied, offline, Wrong } from '../../pieces.tsx'
import { Own } from '../../protection/own.tsx'

const Scan = later(() => import('../../scan.tsx').then((m) => m.default))
type Trouble = 'old' | 'full' | 'away' | 'broken' | 'other'

/** `first`: nothing is connected yet, so this is the page itself. */
export function ConnectPage({ first }: { first?: boolean }) {
  const { wallet, extension } = useAroundWallet()
  const camera = useCamera()
  useEffect(() => void (camera && Scan.load().catch(() => undefined)), [camera])
  const { online } = useAround()
  const [, go] = useLocation()
  const back = useBack(first ? '/settings' : '/sites')
  const here = useWhileHere()
  /** Scanned somewhere else in the wallet. */
  const [given, forget] = useKept('code', '')
  const [typed, setTyped] = useState(given)
  const [scanning, setScanning] = useState(false)
  const [is, setIs] = useState<'busy' | Trouble>()
  const code = siteCode(typed)

  const connect = async (link: string) => {
    const page = here()
    setIs('busy')
    const r = await wallet.connectSite(link).catch(() => 'away' as const)
    if (page.aborted) return
    if (typeof r !== 'string') return go(`/sites/${r.site}`, { replace: true })
    forget('')
    setIs(r)
  }
  const type = (text: string) => {
    setTyped(text)
    const link = siteCode(text)
    if (link) return void connect(link)
    setIs(brokenCode(text) ? 'broken' : undefined)
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, for the code this page was opened with
  useEffect(() => {
    if (code) void connect(code)
  }, [])

  if (scanning)
    return (
      <Own step="scan" onBack={() => setScanning(false)}>
        <Suspense>
          <Scan
            code
            onClose={() => setScanning(false)}
            onFound={(text) => {
              setScanning(false)
              type(text)
              if (!siteCode(text) && !brokenCode(text)) setIs('other')
            }}
          />
        </Suspense>
      </Own>
    )
  const says: Record<Trouble, string> = {
    old: t`This code has run out. Get a new one on the site.`,
    full: t`Too many sites are being connected right now. Try again in a few minutes.`,
    away: t`Couldn’t reach our server. Try again.`,
    broken: t`Part of this code is missing. Copy it again on the site.`,
    other: t`This isn’t a code for connecting. The site’s one starts with “wc:”.`,
  }
  // Nobody reads a code. Its start is enough to see that it's there.
  const shown = code ? `${code.slice(0, 14)}…` : typed
  return (
    <Own step="connect" onBack={back}>
      <Title className="sc-title">{t`Connect a site`}</Title>
      <p className="sc-say">
        {extension
          ? t`On the site, press Connect and pick Stillmine. If it isn’t there, pick WalletConnect and bring its code here.`
          : t`On the site, press Connect and pick WalletConnect. Then bring its code here.`}
      </p>
      <form
        className="contents"
        onSubmit={(e) => {
          e.preventDefault()
          if (code) void connect(code)
          else setIs(brokenCode(typed) ? 'broken' : 'other')
        }}
      >
        <div className="wl-field">
          <span className="wl-grow">
            <span aria-hidden="true">{shown || t`The site’s code`}</span>
            <textarea
              rows={1}
              value={shown}
              readOnly={is === 'busy'}
              aria-label={t`The site’s code`}
              placeholder={t`The site’s code`}
              aria-invalid={!!is && is !== 'busy'}
              spellCheck={false}
              autoCapitalize="none"
              autoComplete="off"
              autoCorrect="off"
              enterKeyHint="go"
              onChange={(e) => type(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return
                e.preventDefault()
                e.currentTarget.form?.requestSubmit()
              }}
            />
          </span>
          {is === 'busy' ? null : typed ? (
            <button type="button" className="wl-pill" onClick={() => type('')}>
              <Trans>Clear</Trans>
            </button>
          ) : (
            <span className="flex gap-2">
              {'clipboard' in navigator && 'readText' in navigator.clipboard && (
                <button
                  type="button"
                  className="wl-pill"
                  onClick={async (e) => {
                    const text = await copied(e.currentTarget)
                    if (text) type(text)
                    if (text && !siteCode(text) && !brokenCode(text)) setIs('other')
                  }}
                >
                  <Trans>Paste</Trans>
                </button>
              )}
              {camera && (
                <button
                  type="button"
                  className="wl-pill !px-2.5"
                  aria-label={t`Scan a code`}
                  onClick={() => setScanning(true)}
                >
                  <QrCode size={18} />
                </button>
              )}
            </span>
          )}
        </div>
        <div className="sc-foot">
          <Wrong>{!online ? offline() : is && is !== 'busy' && says[is]}</Wrong>
          <Button type="submit" busy={is === 'busy'} disabled={!typed || !online}>
            {t`Connect`}
          </Button>
        </div>
      </form>
    </Own>
  )
}
