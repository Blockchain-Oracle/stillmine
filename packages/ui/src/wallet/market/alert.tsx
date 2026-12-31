/**
 * "Tell me at a price", in the place the coin's buttons were: the price, how far that is, and four steps to press. The
 * same price hangs on the graph above it, where it's pulled with a finger.
 */
import { t } from '@lingui/core/macro'
import { type Alert, aimAt, isReach, MOST, newId, tidy } from '@stillmine/core/alerts'
import { placesOf } from '@stillmine/core/prefs'
import { ltr, percent } from '@stillmine/core/say'
import { useEffect, useRef, useState } from 'react'
import { Close } from '../../icons/bold-more.tsx'
import { Button } from '../../parts.tsx'
import { saidHere, useAlerts } from '../alerts.ts'
import { Field, KEEPS } from '../amount/field.tsx'
import { useSign } from '../amount/rows.tsx'
import { useAroundWallet, useMoney, useWallet } from '../bindings.tsx'
import { useWhileHere } from '../frame.tsx'
import { note } from '../note.tsx'
import { useCanTell } from '../told.tsx'
import { type Aiming, moveTo, useAim } from './aim.ts'
import './alert.css'

const STEPS = [-0.1, -0.05, 0.05, 0.1]
/** This near to one of the four, it's that one. */
const SAME = 6e-4

export interface AlertOf {
  coin: string
  name: string
  /** Dollars, now. */
  usd: number
  aim: Aiming
  /** The one that's being changed. */
  edit?: Alert | undefined
  /** On a computer it stands in a card, with a name of its own. */
  stands?: boolean
  onShut: () => void
}
/** What a press on a bell does: another one, unless there are as many as there can be. */
export const useMayAlert = () => {
  const { all } = useAlerts()
  return () => {
    if (all.length < MOST) return true
    note(t`You have ${MOST} price alerts. Delete one first`)
    return false
  }
}

export function AlertTray({ coin, name, usd, aim, edit, stands, onShut }: AlertOf) {
  const { rate, parts } = useMoney()
  const { wallet, tells } = useAroundWallet()
  const { prefs } = useWallet()
  const { set, drop } = useAlerts()
  const sign = useSign()
  const can = useCanTell()
  const here = useWhileHere()
  const is = useAim(aim)
  const [at, setAt] = useState<'price' | 'ask'>('price')
  const [busy, setBusy] = useState<'here' | 'sends'>()
  const [wrong, setWrong] = useState(false)
  const now = usd * rate
  const { used } = parts(0)

  const start = useRef({ now, edit })
  start.current = { now, edit }
  const which = edit?.id
  // biome-ignore lint/correctness/useExhaustiveDependencies: another alert, and it begins at that one
  useEffect(() => {
    const { now, edit } = start.current
    aim.set({ now, to: edit ? (edit.in === used ? edit.said : tidy(edit.usd * rate)) : tidy(now) })
    setAt('price')
    return () => aim.set(undefined)
  }, [aim, which])
  // The market goes on meanwhile.
  useEffect(() => {
    const is = aim.get()
    if (is && is.now !== now) aim.set({ ...is, now })
  }, [aim, now])
  if (!is) return null

  const { to, text } = is
  const goes = aimAt(now, to)
  const typed = text === undefined ? undefined : Number(text || 0)
  const far = typed !== undefined && typed > 0 && !isReach(now, typed)
  const none = typed === 0
  const type = (text: string) => {
    const n = Number(text || 0)
    setWrong(false)
    aim.set({ now, to: n && isReach(now, n) ? n : to, text })
  }
  const says = none
    ? t`Type a price`
    : far
      ? t`Too far from today’s price`
      : !goes
        ? t`It’s there now`
        : goes.up
          ? t`Rises ${by(goes.far)}`
          : t`Falls ${by(goes.far)}`

  const keep = async (sends?: boolean) => {
    if (!goes) return
    const page = here()
    setWrong(false)
    setBusy(sends === false ? 'here' : 'sends')
    try {
      const one: Alert = {
        ...{ id: edit?.id ?? newId(), coin, name, up: goes.up },
        ...{ usd: to / rate, said: to, in: used },
      }
      // Their phone or browser asks too, while the press still counts. The alert is set meanwhile: a browser's question
      // can close our window.
      const may = sends && tells?.ask().catch(() => false)
      if (sends !== undefined) await wallet.prefer((p) => ({ tells: { ...p.tells, price: sends } }))
      await set(one)
      // If they say no there, it's said in here. After a yes, our server hears where to send it. A browser takes a few
      // seconds to make that, and nobody has to wait for it: the alert is set already.
      if (sends && (await may)) void set(one).catch(() => undefined)
      else if (sends) await wallet.prefer((p) => ({ tells: { ...p.tells, price: false } }))
      if (page.aborted) return
      onShut()
      note(t`We’ll tell you at ${saidHere(one)}`)
    } catch {
      if (!page.aborted) setWrong(true)
    } finally {
      if (!page.aborted) setBusy(undefined)
    }
  }
  const press = () => {
    // Asked once, with the first one. After that it's in Settings.
    if (can && prefs.tells?.price === undefined) return setAt('ask')
    void keep()
  }
  const sorry = wrong && (
    <p className="or-wrong" role="alert">
      {t`Couldn’t set it. Try again.`}
    </p>
  )

  if (at === 'ask')
    return (
      <div className="or al">
        <h3>{t`Can we send you a message when it happens?`}</h3>
        {sorry}
        <div className="or-two">
          <Button quiet busy={busy === 'here'} disabled={!!busy} onClick={() => void keep(false)}>
            {t`Only in here`}
          </Button>
          <Button busy={busy === 'sends'} disabled={!!busy} onClick={() => void keep(true)}>
            {t`Send messages`}
          </Button>
        </div>
      </div>
    )
  return (
    <div className="or al">
      {stands && (
        <div className="or-top">
          <h3>{t`Tell me at a price`}</h3>
          <button type="button" className="or-shut" aria-label={t`Close`} onClick={onShut}>
            <Close size={20} />
          </button>
        </div>
      )}
      <div className="al-row">
        <Field
          text={text ?? to.toFixed(placesOf(to))}
          before={sign.before}
          after={sign.after}
          label={t`The price to tell you at, in ${used}`}
          over={far}
          turns={false}
          onType={type}
        />
        <p data-way={none || far || !goes ? undefined : goes.up ? 'up' : 'down'} aria-live="polite">
          {says}
        </p>
      </div>
      <div className="al-steps" dir="ltr">
        {STEPS.map((s) => (
          <button
            key={s}
            type="button"
            {...{ [KEEPS]: '' }}
            aria-pressed={!none && !far && Math.abs(to / now - 1 - s) < SAME}
            onClick={() => [setWrong(false), moveTo(aim, now * (1 + s))]}
          >
            {ltr(`${s < 0 ? '−' : '+'}${percent(Math.abs(s), 0)}`)}
          </button>
        ))}
      </div>
      {sorry}
      <div className="or-two al-two">
        {edit ? (
          <Button
            quiet
            disabled={!!busy}
            onClick={() => [void drop(edit.id), onShut(), note(t`Alert deleted`)]}
          >{t`Delete`}</Button>
        ) : (
          <Button quiet disabled={!!busy} onClick={onShut}>{t`Cancel`}</Button>
        )}
        <Button busy={!!busy} disabled={!goes || none || far} onClick={press}>
          {edit ? t`Save` : t`Tell me`}
        </Button>
      </div>
    </div>
  )
}

/** "4.8%", and past ten percent nobody needs the tenth. */
const by = (far: number) => ltr(percent(Math.abs(far), Math.abs(far) < 0.0995 ? 1 : 0))
