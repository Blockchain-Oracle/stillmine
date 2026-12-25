/** A change to the wallet itself, from the passkey to its end. The same page for every kind. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { TIME } from '@stillmine/core/config'
import type { ChangeNow } from '@stillmine/core/wallet'
import { CHANGING, changeStopped, mayLeave } from '@stillmine/core/words'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { FaceId } from '../../icons.tsx'
import { Button, Spinner } from '../../parts.tsx'
import { useAroundWallet, useNow, useSaved } from '../bindings.tsx'
import { deviceKind, deviceName, thisDevice } from '../device.ts'
import { Page } from '../frame.tsx'
import { usePasskey } from '../outside.tsx'
import { CopyButton, Logo, offline, TextButton, Wrong } from '../pieces.tsx'
import { Device, Paper, Rest } from '../rest.tsx'

/** Until the account opens, nothing has happened, so closing this only means starting again. */
const AT = { reading: 0, storing: 0, opening: 1, changing: 1, done: 2 }

export function ChangingPage({ change: c }: { change: ChangeNow }) {
  const { wallet } = useAroundWallet()
  const { owner, keys } = useSaved()
  const { online } = useAround()
  const { busy, problem, ask } = usePasskey()
  const [, go] = useLocation()
  const now = useNow()
  const says = CHANGING[c.want.kind](c.want)
  const close = () => {
    const left = c.want.kind === 'leave' && c.step === 'done'
    const home = left || c.want.kind === 'coin' || c.want.kind === 'collection'
    void wallet.seen().then(() => go(home ? '/' : '/protection'))
  }

  // What it's about is what to look at: the coin being added, the device cut off, the words switched off.
  const coin = c.want.kind === 'coin' ? c.want.coin : undefined
  const cut = c.want.kind === 'remove' ? c.want : undefined
  const on = cut?.keys[0] && keys?.[cut.keys[0]]?.on
  const it = coin ? (
    <Logo id={coin} code={coin.split(':')[0] ?? coin} />
  ) : cut?.was === 'words' ? (
    <Paper />
  ) : cut ? (
    <Device kind={on ? deviceKind(on) : 'phone'} off />
  ) : undefined
  const ringed = !cut
  /** One device goes by its name. Nobody has to guess which laptop it was. */
  const done = on && !cut?.was && cut?.keys.length === 1 ? t`${deviceName(on)} is cut off` : says.done
  if (c.step === 'done')
    return (
      <Page
        title={done}
        rest={<Rest ring={c.want.kind === 'leave' || !ringed ? undefined : true}>{it}</Rest>}
      >
        <p className="wl-say" role="status">
          {says.note}
        </p>
        <div className="wl-foot">
          <Button onClick={close}>{t`Done`}</Button>
        </div>
      </Page>
    )
  if (c.stopped) {
    const leaving = mayLeave(c)
    const { title, text, over } = changeStopped(c.stopped, leaving)
    const low = c.stopped.code === 'too-little' && !c.stopped.open
    const elsewhere = c.stopped.detail === 'other-window'
    const again = (want = c.want) => ask('change', () => wallet.change(want))
    return (
      <Page
        title={title}
        back={busy ? undefined : '/'}
        rest={<Rest asks>{over ? <Device kind={deviceKind(thisDevice())} /> : it}</Rest>}
      >
        <p className="wl-say" role="status">
          {text}
        </p>
        <div className="wl-foot">
          <Wrong>{online ? problem : offline()}</Wrong>
          {low && <CopyButton text={owner} />}
          {!over && !elsewhere && (
            <Button quiet={low} busy={!!busy} disabled={!online} onClick={() => again()}>
              {c.stopped.open
                ? t`Finish it`
                : leaving === 'leaving'
                  ? t`Leave Stillmine`
                  : leaving
                    ? t`Stay with Stillmine`
                    : t`Try again`}{' '}
              {!busy && <FaceId size={20} />}
            </Button>
          )}
          {over ? (
            <Gone />
          ) : c.stopped.open ? (
            // What they wanted may be the very thing that can't work. Closing it always comes first.
            c.want.kind !== 'renew' && (
              <TextButton disabled={!!busy} onClick={() => again({ kind: 'renew', heals: 'open' })}>
                {t`Just lock it`}
              </TextButton>
            )
          ) : leaving && !elsewhere ? (
            // Walking away would leave signed papers around that give the address away.
            c.want.kind === 'leave' && (
              <TextButton
                disabled={!!busy || !online}
                onClick={() => again({ kind: 'renew', heals: 'leaving', ...(c.id && { off: c.id }) })}
              >
                {t`Stay with Stillmine`}
              </TextButton>
            )
          ) : (
            <TextButton disabled={!!busy} onClick={close}>
              {elsewhere ? t`Close` : t`Not now`}
            </TextButton>
          )}
        </div>
      </Page>
    )
  }
  const at = AT[c.step]
  return (
    <Page
      title={says.doing}
      rest={<Rest ring={ringed ? { parts: 3, done: at + 1, now: online } : undefined}>{it}</Rest>}
      back={at && !c.alone ? '/' : undefined}
    >
      <p className="wl-say" role="status">
        {!online
          ? t`You’re offline. It carries on when you’re back.`
          : now - c.at > TIME.bringing
            ? t`Taking longer than usual. Your money is fine.`
            : c.alone
              ? t`Keep this open. Our server is away, so this device does it.`
              : at
                ? t`You can leave this. It finishes by itself.`
                : t`Keep this open for a moment.`}
      </p>
      {!ringed && online && (
        <p className="mt-4">
          <Spinner />
        </p>
      )}
      <p className="sr-only">
        <Trans>Step {at + 2} of 3</Trans>
      </p>
    </Page>
  )
}

/** This device's key opens nothing anymore. The words do, if they have them. */
export function Gone() {
  const { wallet } = useAroundWallet()
  const [, go] = useLocation()
  return (
    <>
      <Button
        onClick={() => {
          wallet.add()
          go('/bring', { state: 'backup' })
        }}
      >
        {t`Use my backup words`}
      </Button>
      <TextButton onClick={() => void wallet.forgetWallet()}>{t`Forget it on this device`}</TextButton>
    </>
  )
}
