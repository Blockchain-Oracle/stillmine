/** A change to the wallet itself, from the passkey to its end. The same page for every kind. */
import { TIME } from '@stillmine/core/config'
import type { ChangeNow } from '@stillmine/core/wallet'
import { CHANGING, changeStopped, mayLeave } from '@stillmine/core/words'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { AlertCircle, CheckCircle, FaceId, ShieldTick } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useNow, useSaved } from '../bindings.tsx'
import { Page } from '../frame.tsx'
import { usePasskey } from '../outside.tsx'
import { CopyButton, OFFLINE, Step, type StepIs, TextButton, Wrong } from '../pieces.tsx'

/** Until the account opens, nothing has happened, so closing this only means starting again. */
const AT = { reading: 0, storing: 0, opening: 1, changing: 1, done: 2 }

export function ChangingPage({ change: c }: { change: ChangeNow }) {
  const { wallet } = useAroundWallet()
  const { owner } = useSaved()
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

  if (c.step === 'done')
    return (
      <Page title={says.done} mark={<CheckCircle size={26} />}>
        <p className="wl-say" role="status">
          {says.note}
        </p>
        <div className="wl-foot">
          <Button onClick={close}>Done</Button>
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
      <Page title={title} back={busy ? undefined : '/'} mark={<AlertCircle size={26} />} asks>
        <p className="wl-say" role="status">
          {text}
        </p>
        <div className="wl-foot">
          <Wrong>{online ? problem : OFFLINE}</Wrong>
          {low && <CopyButton text={owner} />}
          {!over && !elsewhere && (
            <Button quiet={low} busy={!!busy} disabled={!online} onClick={() => again()}>
              {c.stopped.open ? 'Finish it' : 'Try again'} {!busy && <FaceId size={20} />}
            </Button>
          )}
          {over ? (
            <Button onClick={() => void wallet.forgetWallet()}>Forget it on this device</Button>
          ) : c.stopped.open ? (
            // What they wanted may be the very thing that can't work. Closing it always comes first.
            c.want.kind !== 'renew' && (
              <TextButton disabled={!!busy} onClick={() => again({ kind: 'renew', heals: 'open' })}>
                Just lock it
              </TextButton>
            )
          ) : leaving && !elsewhere ? (
            // Walking away would leave signed papers around that give the address away.
            c.want.kind === 'leave' && (
              <TextButton
                disabled={!!busy || !online}
                onClick={() => again({ kind: 'renew', heals: 'leaving', ...(c.id && { off: c.id }) })}
              >
                Stay with Stillmine
              </TextButton>
            )
          ) : (
            <TextButton disabled={!!busy} onClick={close}>
              {elsewhere ? 'Close' : 'Not now'}
            </TextButton>
          )}
        </div>
      </Page>
    )
  }
  const at = AT[c.step]
  const is = (n: number): StepIs => (n < at ? 'done' : n === at ? 'now' : 'later')
  return (
    <Page title={says.doing} mark={<ShieldTick size={26} />} back={at && !c.alone ? '/' : undefined}>
      <p className="wl-say" role="status">
        {!online
          ? 'You’re offline. It carries on when you’re back.'
          : now - c.at > TIME.bringing
            ? 'Taking longer than usual. Your money is fine.'
            : c.alone
              ? 'Keep this open. Our server is away, so this device does it.'
              : at
                ? 'You can leave this. It finishes by itself.'
                : 'Keep this open for a moment.'}
      </p>
      <ol className="wl-steps">
        <Step is="done">Approved</Step>
        <Step is={is(0)}>{at ? 'Ready' : 'Getting ready'}</Step>
        <Step is={is(1)}>Changing it on Stellar</Step>
      </ol>
    </Page>
  )
}
