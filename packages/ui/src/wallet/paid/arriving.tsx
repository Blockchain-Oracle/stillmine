/**
 * Money that lands while they're on any page but Home, which has a line for it. The start of its receipt comes out of the
 * top edge, with whoever paid on it. A press opens the rest, and it leaves by itself.
 */
import { t } from '@lingui/core/macro'
import type { Arrival } from '@stillmine/core/read/arrivals'
import { ltr } from '@stillmine/core/say'
import { short } from '@stillmine/core/words'
import { type PointerEvent, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'wouter'
import { NEWS, useCalled, useHome, useSaved } from '../bindings.tsx'
import { Face } from '../face.tsx'
import { tap, watched } from '../landing.ts'
import { brief, fromWhom } from '../pieces.tsx'
import { Coin } from '../swap/note.tsx'
import './paid.css'

/** Milliseconds it takes to go. As long as in the styles. */
const LEAVES = 280
/** Pushed up this far, in pixels, it goes. */
const FAR = 18

/** A drawer that's open keeps everything outside it from being pressed, or even seen. The stage has the wallet's colour. */
const top = () =>
  [...document.querySelectorAll<HTMLElement>('dialog[open]')].at(-1) ??
  document.querySelector('.wl-stage') ??
  document.body

/** `news`: watched for by whoever draws this, so nothing is missed while this code is still on its way. `told`: whatever is on screen already says it. `under`: the page the receipt goes over. */
export function Arriving({ news, told, under }: { news: Arrival | undefined; told: boolean; under: string }) {
  const said = useRef(told)
  said.current = told
  const [now, setNow] = useState<Arrival>()
  const [leaves, setLeaves] = useState(false)
  useEffect(() => {
    if (!news) return
    let here = true
    void watched().then(() => {
      if (!here || said.current) return
      setLeaves(false)
      setNow(news)
      tap()
    })
    return () => {
      here = false
    }
  }, [news])
  useEffect(() => {
    if (!now) return
    const id = setTimeout(() => (leaves ? setNow(undefined) : setLeaves(true)), leaves ? LEAVES : NEWS)
    return () => clearTimeout(id)
  }, [now, leaves])
  return now ? (
    <Slip key={now.hashes[0]} of={now} {...{ under, leaves }} onAway={() => setLeaves(true)} />
  ) : null
}

function Slip({
  of: a,
  under,
  leaves,
  onAway,
}: {
  of: Arrival
  under: string
  leaves: boolean
  onAway: () => void
}) {
  const { id } = useSaved()
  const { data } = useHome()
  const called = useCalled()
  const [at, go] = useLocation()
  const [host, setHost] = useState(top)
  // The drawer it's in can close, or another one open.
  // biome-ignore lint/correctness/useExhaustiveDependencies: every drawer is in the address
  useEffect(() => {
    const id = setTimeout(() => setHost(top()), LEAVES)
    return () => clearTimeout(id)
  }, [at])
  const from = a.hashes.length === 1 && !a.across ? a.from : undefined
  const row = data?.history?.rows.find((r) => r.hash === a.hashes[0] && r.coin?.id === a.coin)
  const open = () => {
    onAway()
    if (a.hashes.length > 1 || !row) return go('/activity')
    go(`/activity/${encodeURIComponent(row.id)}`, {
      // One drawer takes the other one's place, so Back still goes to the page.
      replace: at !== under,
      state: { row, of: id, from: under },
    })
  }
  const pull = useRef<number>(undefined)
  const box = useRef<HTMLButtonElement>(null)
  const move = (e: PointerEvent) => {
    if (pull.current === undefined) return
    const by = e.clientY - pull.current
    box.current?.style.setProperty('--pull', `${by < 0 ? by : by / 5}px`)
  }
  const drop = (e: PointerEvent) => {
    if (pull.current === undefined) return
    const by = e.clientY - pull.current
    pull.current = undefined
    box.current?.style.removeProperty('--pull')
    if (by < -FAR) onAway()
  }
  return createPortal(
    <div className="ar" role="status" data-leaves={leaves || undefined}>
      <button
        ref={box}
        type="button"
        onClick={open}
        onPointerDown={(e) => {
          pull.current = e.clientY
        }}
        onPointerMove={move}
        onPointerUp={drop}
        onPointerCancel={drop}
      >
        {from ? (
          <Face of={from} name={called(from) === short(from) ? undefined : called(from)} size={46} />
        ) : (
          <Coin of={{ coin: a.coin, at: 'stellar' }} size={46} />
        )}
        <span>
          <b>{ltr(`+${brief(a.amount)}\u00a0${a.code}`)}</b>
          <small>{t`From ${fromWhom(a, called)}`}</small>
        </span>
      </button>
    </div>,
    host,
  )
}
