/** A change to the wallet itself, from the passkey to its end. The same page for every kind. */
import { t } from '@lingui/core/macro'
import { TIME } from '@stillmine/core/config'
import type { ChangeNow } from '@stillmine/core/wallet'
import { CHANGING, changeStopped, mayLeave } from '@stillmine/core/words'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { FaceId } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useNow, useSaved, useToWords } from '../bindings.tsx'
import { deviceName } from '../device.ts'
import { type Step, Steps } from '../drawn.tsx'
import { readEarn } from '../earn/draft.ts'
import { Title, useWhileHere } from '../frame.tsx'
import { usePasskey } from '../outside.tsx'
import { CopyButton, codeOf, Logo, offline, TextButton, Wrong } from '../pieces.tsx'
import { readSwap } from '../swap/draft.ts'
import { Own } from './own.tsx'

/** Until the account opens, nothing has happened, so closing this only means starting again. */
const AT = { reading: 0, storing: 0, opening: 1, changing: 1, done: 2 }

export function ChangingPage({ change: c }: { change: ChangeNow }) {
  const { wallet } = useAroundWallet()
  const { id, owner, keys } = useSaved()
  const { online } = useAround()
  const { busy, problem, ask } = usePasskey()
  const here = useWhileHere()
  const [, go] = useLocation()
  const now = useNow()
  const says = CHANGING[c.want.kind](c.want)
  /** The coin they wanted to swap into can arrive now. */
  const swaps = c.want.kind === 'coin' && readSwap(id).into === c.want.coin
  /** Or the one they wanted to borrow, or to be paid by the pool in. */
  const earn = readEarn(id)
  const earns = c.want.kind === 'coin' && earn.coin === c.want.coin && earn.does
  /** They still have something in the pool, and it can't come along. */
  const inPool = c.stopped?.detail === 'in-pool'
  const close = () => {
    const left = c.want.kind === 'leave' && c.step === 'done'
    const home = left || c.want.kind === 'coin' || c.want.kind === 'collection'
    void wallet
      .seen()
      .then(() =>
        go(earns ? `/earn/${earns}` : inPool ? '/earn' : swaps ? '/swap' : home ? '/' : '/protection'),
      )
  }

  const cut = c.want.kind === 'remove' ? c.want : undefined
  const on = cut?.keys[0] && keys?.[cut.keys[0]]?.on
  /** One device goes by its name. Nobody has to guess which laptop it was. */
  const done = on && !cut?.was && cut?.keys.length === 1 ? t`${deviceName(on)} is cut off` : says.done
  const coin = c.want.kind === 'coin' ? c.want.coin : undefined
  const title = (words: string) =>
    coin ? (
      <header className="sc-costs">
        <Logo id={coin} code={codeOf(coin)} />
        <Title className="sc-title">{words}</Title>
      </header>
    ) : (
      <Title className="sc-title">{words}</Title>
    )
  if (c.step === 'done')
    return (
      <Own step="done">
        {title(done)}
        <p className="sc-say" role="status">
          {says.note}
        </p>
        <div className="sc-foot">
          <Button onClick={close}>{earns ? t`Continue` : swaps ? t`Back to the swap` : t`Done`}</Button>
        </div>
      </Own>
    )
  if (c.stopped) {
    const leaving = mayLeave(c)
    const { title: why, text, over } = changeStopped(c.stopped, leaving)
    const low = c.stopped.code === 'too-little' && !c.stopped.open
    const again = (want = c.want) => ask('change', () => wallet.change(want, here()))
    return (
      <Own step="stopped" onBack={busy ? undefined : () => go('/')}>
        {over ? <Title className="sc-title">{why}</Title> : title(why)}
        <p className="sc-say" role="status">
          {text}
        </p>
        <div className="sc-foot">
          <Wrong>{online ? problem : offline()}</Wrong>
          {low && <CopyButton text={owner} />}
          {inPool && <Button onClick={close}>{t`Go to Earn`}</Button>}
          {!over && !inPool && (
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
          {inPool ? null : over ? (
            <Gone />
          ) : c.stopped.open ? (
            // What they wanted may be the very thing that can't work. Closing it always comes first.
            c.want.kind !== 'renew' && (
              <TextButton disabled={!!busy} onClick={() => again({ kind: 'renew', heals: 'open' })}>
                {t`Just lock it`}
              </TextButton>
            )
          ) : leaving ? (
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
            <TextButton disabled={!!busy} onClick={close}>{t`Not now`}</TextButton>
          )}
        </div>
      </Own>
    )
  }
  const at = AT[c.step]
  // The passkey has answered, or this page wouldn't be here.
  const steps: Step[] = [
    { name: t`Approve`, ms: 400 },
    { name: t`Get your wallet ready`, ms: 11_000 },
    { name: c.want.kind === 'leave' ? t`Hand it over` : t`Make the change and lock it`, ms: 20_000 },
  ]
  return (
    <Own step="going" onBack={at && !c.alone ? () => go('/') : undefined}>
      {title(says.doing)}
      <Steps steps={steps} done={at + 1} waits={!online} />
      <p className="sr-only" role="status">
        {steps[at + 1]?.name}
      </p>
      <p className="sc-say" role="status">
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
    </Own>
  )
}

/** This device's key opens nothing anymore. The words do, if they have them. */
export function Gone() {
  const { wallet, extension } = useAroundWallet()
  const toWords = useToWords()
  return (
    <>
      <Button
        onClick={() => {
          if (!extension || extension.place === 'tab') wallet.add()
          toWords()
        }}
      >
        {t`Use my backup words`}
      </Button>
      <TextButton onClick={() => void wallet.forgetWallet()}>{t`Forget it on this device`}</TextButton>
    </>
  )
}
