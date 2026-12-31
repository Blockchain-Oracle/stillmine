/** A small change to the wallet, from the yes to the end, in the drawer it was asked for in: a coin, or a collection. */
import { t } from '@lingui/core/macro'
import { TIME } from '@stillmine/core/config'
import type { ChangeNow } from '@stillmine/core/wallet'
import { CHANGING, changeStopped } from '@stillmine/core/words'
import { type ReactNode, useEffect, useRef } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { FaceId } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useNow } from '../bindings.tsx'
import { useWhileHere } from '../frame.tsx'
import { usePasskey } from '../outside.tsx'
import { offline, TextButton } from '../pieces-more.tsx'
import type { Ends } from '../swap/crossing.tsx'
import { Foot, Way } from '../swap/deal.tsx'
import { useTap, View } from '../swap/going.tsx'

/** How far along the line it is. */
const FAR: Record<ChangeNow['step'], number> = {
  reading: 0.14,
  storing: 0.3,
  opening: 0.52,
  changing: 0.78,
  done: 1,
}

/**
 * What left the wallet halfway, or can't be done from here at all, is about the wallet, and that has a page of its own.
 * `ours`: it's what this drawer is for. However they leave that, they've seen how it ended.
 */
export function useDeep(here: boolean, change: ChangeNow | undefined, ours: boolean) {
  const { wallet } = useAroundWallet()
  const [, go] = useLocation()
  const deep = here && !!change && !ours
  useEffect(() => {
    if (deep) go('/protection', { replace: true })
  }, [deep, go])
  const over = ours && (change?.step === 'done' || !!change?.stopped)
  const was = useRef(here)
  useEffect(() => {
    if (was.current && !here && over) void wallet.seen()
    was.current = here
  }, [here, over, wallet])
  return deep
}

/** The same steps as everything else that waits for Stellar. `children`: what they can do once it's done. */
export function Going({
  change: c,
  sides,
  onClose,
  children,
}: {
  change: ChangeNow
  sides: Ends
  onClose: () => void
  children: ReactNode
}) {
  const { wallet } = useAroundWallet()
  const { online } = useAround()
  const { busy, problem, ask } = usePasskey()
  const [, go] = useLocation()
  const here = useWhileHere()
  const now = useNow()
  const says = CHANGING[c.want.kind](c.want)
  const done = c.step === 'done'
  useTap(done)
  if (c.stopped) {
    const { title, text } = changeStopped(c.stopped)
    const low = c.stopped.code === 'too-little'
    return (
      <View {...{ sides }} state="stopped" done={0} big={title} says={text}>
        <Foot wrong={online ? problem : offline()}>
          {low ? (
            <Button onClick={() => go('/receive', { replace: true, state: window.history.state })}>
              {t`Get paid`}
            </Button>
          ) : (
            <Button
              busy={!!busy}
              disabled={!online}
              onClick={() => void ask('change', () => wallet.change(c.want, here()))}
            >
              {t`Try again`} {!busy && <FaceId size={20} />}
            </Button>
          )}
          <TextButton disabled={!!busy} onClick={onClose}>{t`Not now`}</TextButton>
        </Foot>
      </View>
    )
  }
  if (done)
    return (
      <View {...{ sides }} state="done" done={1} good big={says.done} says={says.note}>
        <Foot>{children}</Foot>
      </View>
    )
  const at = c.step === 'reading' || c.step === 'storing' ? 0 : 1
  return (
    <View
      {...{ sides }}
      state="moving"
      done={FAR[c.step]}
      big={says.doing}
      says={
        !online
          ? t`You’re offline. It carries on when you’re back.`
          : now - c.at > TIME.bringing
            ? t`Taking longer than usual. Your money is fine.`
            : c.alone
              ? t`Keep this open. Our server is away, so this device does it.`
              : at
                ? t`You can leave this. It finishes by itself.`
                : t`Keep this open for a moment.`
      }
    >
      <Way
        steps={[t`Approved`, t`Get your wallet ready`, t`Make the change and lock it`]}
        done={at + 1}
        waits={!online}
      />
      <Foot>
        <Button quiet disabled={!at || c.alone} onClick={onClose}>{t`Close`}</Button>
      </Foot>
    </View>
  )
}
