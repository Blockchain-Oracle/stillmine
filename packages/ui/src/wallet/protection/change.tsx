/** A change to the wallet itself, from the passkey to its end. The line on it is only cut, or joined, once Stellar has it. */
import { t } from '@lingui/core/macro'
import { TIME } from '@stillmine/core/config'
import type { ChangeNow, Saved } from '@stillmine/core/wallet'
import { CHANGING, changeStopped, mayLeave } from '@stillmine/core/words'
import { useRef, useState } from 'react'
import { useAround } from '../../data.tsx'
import { Page } from '../../icons/bold.tsx'
import { Picture } from '../../icons/bold-more.tsx'
import { Again, Scissors } from '../../icons/bold-safe.tsx'
import { FaceId } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useNow, useSaved, useWallet } from '../bindings.tsx'
import { deviceKind, deviceName } from '../device.ts'
import { useWhileHere } from '../frame.tsx'
import { usePasskey } from '../outside.tsx'
import { CopyButton, codeOf, Logo, offline, TextButton } from '../pieces.tsx'
import { Foot, Way } from '../swap/deal.tsx'
import { useTap } from '../swap/going.tsx'
import { early, useEnough } from './drawer.tsx'
import { Gone } from './gone.tsx'
import { coinIn } from './says.ts'
import { markOf, OneStrand } from './strands.tsx'

/** What it was stays on screen while the drawer goes. */
export function ChangeOn() {
  const { change } = useWallet()
  const last = useRef(change)
  if (change) last.current = change
  return last.current ? <On key={last.current.at} change={last.current} /> : null
}

type Known = Saved['keys']
function Drawn({ of: c, keys }: { of: ChangeNow; keys: Known }) {
  const { owner, name } = useSaved()
  const { want } = c
  const done = c.step === 'done'
  const coin = coinIn(want)
  if (want.kind === 'remove') {
    const [first = '', ...more] = want.keys
    const k = keys?.[first]
    const Of = more.length
      ? Scissors
      : markOf({
          is: k?.is === 'words' || want.was === 'words' ? 'words' : k || want.was ? 'device' : 'other',
          kind: k?.on ? deviceKind(k.on) : 'phone',
        })
    return (
      <OneStrand is={done ? 'off' : 'on'} {...{ owner, name }}>
        <Of size={30} />
      </OneStrand>
    )
  }
  return (
    <OneStrand
      is={want.kind === 'drop' ? (done ? 'off' : 'on') : done || want.kind === 'renew' ? 'on' : 'none'}
      {...{ owner, name }}
    >
      {coin ? (
        <Logo id={coin} code={codeOf(coin)} big />
      ) : want.kind === 'leave' ? (
        <Page size={30} />
      ) : want.kind === 'collection' ? (
        <Picture size={30} />
      ) : (
        <Again size={30} />
      )}
    </OneStrand>
  )
}

const Told = ({ big, children, good }: { big: string; children: string; good?: boolean }) => (
  <p className="go-says" data-done={good || undefined} role="status">
    <b>{big}</b>
    <span>{children}</span>
  </p>
)

function On({ change: c }: { change: ChangeNow }) {
  const { wallet } = useAroundWallet()
  const saved = useSaved()
  const { owner } = saved
  // Whatever was cut off is forgotten at the end, and its name is still said then.
  const [keys] = useState<Known>(saved.keys)
  const { online } = useAround()
  const { busy, problem, ask } = usePasskey()
  const here = useWhileHere()
  const now = useNow()
  const { seen, away, inPool, next } = useEnough(c)
  const says = CHANGING[c.want.kind](c.want)
  useTap(c.step === 'done')

  if (c.step === 'done') {
    const cut = c.want.kind === 'remove' ? c.want : undefined
    const on = cut?.keys[0] && keys?.[cut.keys[0]]?.on
    /** One device goes by its name. Nobody has to guess which laptop it was. */
    const done = on && !cut?.was && cut?.keys.length === 1 ? t`${deviceName(on)} is cut off` : says.done
    return (
      <div className="ck">
        <Drawn of={c} keys={keys} />
        <Told big={done}>{says.note}</Told>
        <Foot>
          <Button onClick={seen}>
            {next === 'earn' ? t`Continue` : next === 'swap' ? t`Back to the swap` : t`Done`}
          </Button>
        </Foot>
      </div>
    )
  }
  if (c.stopped) {
    const leaving = mayLeave(c)
    const { title, text, over } = changeStopped(c.stopped, leaving)
    const low = c.stopped.code === 'too-little' && !c.stopped.open
    const again = (want = c.want) => ask('change', () => wallet.change(want, here()))
    return (
      <div className="ck">
        <Drawn of={c} keys={keys} />
        <Told big={title}>{text}</Told>
        <Foot wrong={online ? problem : offline()}>
          {low && <CopyButton text={owner} />}
          {inPool && <Button onClick={seen}>{t`Go to Earn`}</Button>}
          {!over && !inPool && (
            <Button quiet={low} busy={!!busy} disabled={!online} onClick={() => again()}>
              {!busy && <FaceId size={22} />}{' '}
              {c.stopped.open
                ? t`Finish it`
                : leaving === 'leaving'
                  ? t`Leave Stillmine`
                  : leaving
                    ? t`Stay with Stillmine`
                    : t`Try again`}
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
            <TextButton disabled={!!busy} onClick={seen}>{t`Not now`}</TextButton>
          )}
        </Foot>
      </div>
    )
  }
  const begun = c.step === 'opening' || c.step === 'changing'
  return (
    <div className="ck">
      <Drawn of={c} keys={keys} />
      <Told big={says.doing}>
        {!online
          ? t`You’re offline. It carries on when you’re back.`
          : now - c.at > TIME.bringing
            ? t`Taking longer than usual. Your money is fine.`
            : c.alone
              ? t`Keep this open. Our server is away, so this device does it.`
              : begun
                ? t`You can leave this. It finishes by itself.`
                : t`Keep this open for a moment.`}
      </Told>
      <Way
        steps={[
          t`Approved`,
          t`Get your wallet ready`,
          c.want.kind === 'leave' ? t`Hand it over` : t`Make the change and lock it`,
        ]}
        done={begun ? 2 : 1}
        waits={!online}
      />
      <Foot>
        <Button quiet disabled={early(c)} onClick={away}>{t`Close`}</Button>
      </Foot>
    </div>
  )
}
