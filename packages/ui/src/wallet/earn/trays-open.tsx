/**
 * The one thing somebody is doing here: putting in, taking out, borrowing, paying back. It stands at the foot of a phone
 * or in the card beside the page, and after the slide what comes of it stands in the same place.
 */
import { t } from '@lingui/core/macro'
import { USDC } from '@stillmine/core/config'
import { type RefObject, useCallback, useEffect, useRef, useState } from 'react'
import { useSaved, useVisits, useWallet } from '../bindings.tsx'
import { useEscape } from '../escape.ts'
import { useOpen, useWide } from '../frame.tsx'
import { useTray } from '../market/tray.ts'
import { note } from '../note.tsx'
import { goesOn } from '../rounds/bet.tsx'
import { After } from './after.tsx'
import { Borrow } from './borrow.tsx'
import { BEGINS, type Borrowing } from './borrowing.ts'
import { More } from './more.tsx'
import { PayBack } from './pay-back.tsx'
import type { Place } from './places.ts'
import { PutIn } from './put-in.tsx'
import { TakeOut } from './take-out.tsx'
import type { Said, Task } from './trays.tsx'

/** The tray goes down before it's gone. In milliseconds. */
const LEAVES = 240

interface TraysOf {
  page: RefObject<HTMLElement | null>
  foot: RefObject<HTMLElement | null>
  /** The place it's about, for putting in and taking out. */
  place: Place | undefined
  b: Borrowing
  /** They came for this. */
  first?: Task | undefined
  /** One that was slid for already. */
  made?: string | undefined
  /** What always stands beside the page on a computer. */
  rests: Task | undefined
}

export function useTrays({ page, foot, place, b, first, made: before, rests }: TraysOf) {
  const { network } = useSaved()
  const { actions } = useWallet()
  const visits = useVisits()
  const open = useOpen()
  const wide = useWide()
  const [task, setTask] = useState<Task | undefined>(first)
  const [made, setMade] = useState<{ id: string; said: Said } | undefined>(
    before ? { id: before, said: {} } : undefined,
  )
  const [leaves, setLeaves] = useState(false)
  const [step, setStep] = useState(BEGINS)
  const [ends, setEnds] = useState<number>()
  const [typed, setTyped] = useState<number>()
  /** A new form, with nothing typed in it. */
  const [turn, setTurn] = useState(0)
  const [used, setUsed] = useState(false)
  const holds = useRef(false)
  const onEnds = useCallback((at: number | undefined) => setEnds(at), [])
  const onSum = useCallback((usd: number | undefined) => setTyped(usd), [])

  const action = actions.find((a) => a.id === made?.id)
  const its = action?.what.kind === 'earn' ? action.what : undefined
  const busy = !!action && !!its
  // Once it's sent, nothing needs this page anymore. The tray that said so is gone.
  useEffect(() => {
    if (busy) holds.current = false
  }, [busy])
  // What they own changes at the top, so that's what they see while it goes.
  useEffect(() => {
    const el = page.current
    if (busy && !wide && !el?.querySelector('.gr-plot')) el?.scrollTo({ top: 0, behavior: 'smooth' })
  }, [busy, wide, page])
  const does = task ?? (wide && !busy ? rests : undefined)
  const tray = !wide && !leaves && (!!task || busy)

  const change = (to: Task) => {
    if (visits) return open('/swap')
    if (holds.current) return note(t`Keep this page open until it’s done`)
    setMade(undefined)
    setLeaves(false)
    setTask(to)
    setUsed(true)
  }
  /** One that was approved somewhere else, or before this page was opened. */
  const follow = (id: string) => {
    setTask(undefined)
    setLeaves(false)
    setMade({ id, said: {} })
  }
  const over = () => {
    setTask(undefined)
    setMade(undefined)
    setLeaves(false)
    setUsed(false)
    setTurn((n) => n + 1)
  }
  const end = () => {
    if (wide) return over()
    setLeaves(true)
    setTimeout(over, LEAVES)
  }
  const shut = () => {
    if (holds.current) return note(t`Keep this page open until it’s done`)
    if (goesOn(actions, made?.id)) note(t`It goes on. We’ll tell you`)
    end()
  }
  useTray(page, foot, tray)
  useEscape(tray || (wide && task) ? shut : undefined)

  const onMade = (id: string, said: Said) => setMade({ id, said })
  const onUse = () => setUsed(true)
  const onClose = wide && !task ? undefined : shut
  const how = { onMade, onClose, holds, onTask: change, onUse }
  const circles = USDC[network]
  const key = `${does} ${place?.id} ${turn}`
  const form =
    busy && action && its ? (
      <After
        {...{ a: action, what: its, said: made?.said ?? {} }}
        owed={b.known ? b.owed : undefined}
        onAgain={() => setMade(undefined)}
        onDone={end}
        onClose={wide ? undefined : shut}
      />
    ) : (does === 'in' || does === 'out') && place ? (
      place.how !== 'pool' && place.how !== 'vault' ? undefined : does === 'in' ? (
        <PutIn key={key} {...{ place, circles, onSum }} {...how} />
      ) : (
        <TakeOut key={key} {...{ place, circles }} {...how} />
      )
    ) : does === 'borrow' ? (
      <Borrow key={`borrow ${turn}`} of={b} onStep={setStep} {...{ step, onEnds }} {...how} />
    ) : does === 'back' ? (
      <PayBack key={`back ${turn}`} of={b} {...{ circles, onEnds }} {...how} />
    ) : does === 'more' || does === 'less' ? (
      <More key={key} of={b} back={does === 'less'} {...{ onEnds }} {...how} />
    ) : undefined

  const follows = !wide || used
  return {
    ...{ form, task, does, tray, busy, leaves, change, follow, shut, step, setStep },
    /** In dollars, while they're putting in. On a computer the form always stands there, so only once it was touched. */
    typed:
      busy && its?.does === 'lend' && action?.state !== 'done'
        ? made?.said.usd
        : does === 'in' && follows && !leaves
          ? typed
          : undefined,
    /** Where a loan they're choosing would end. */
    chosen: busy || !follows ? undefined : ends,
  }
}
export type Trays = ReturnType<typeof useTrays>
