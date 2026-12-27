/**
 * Bringing dollars over from another wallet: what its addresses have, and asking it to send them. The pages around it
 * only draw what this says.
 */
import { t } from '@lingui/core/macro'
import { type Bringing, bringHere, type OtherError } from '@stillmine/core/across/bring'
import { toStellar } from '@stillmine/core/across/circle'
import type { Announced } from '@stillmine/core/across/coming'
import { askThere, follow } from '@stillmine/core/across/phone'
import { OTHERS, type OtherId, type Shows } from '@stillmine/core/config'
import { PLACES, placeAt, SOLANA } from '@stillmine/core/config/others'
import { useQueries, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useAroundWallet, useSaved, useWaited } from '../bindings.tsx'
import { useWhileHere } from '../frame.tsx'
import { type Flow, isAlike, newId, writeFlow } from './flow.ts'
import { onSwitch, type Their } from './here.ts'
import { keep } from './kept.ts'
import { feesQuery, holdsQuery, isSoon, wayQuery, whyNot } from './says.ts'

export type Written = Flow & { their: Their; at: Shows }
export const isWritten = (f: Flow): f is Written => !!f.their && !!f.at

/** One slow network doesn't keep the others waiting. */
const ENOUGH = 2_500

/** What their addresses have on every network we can bring it from, the most first. */
export function useThere(at: Shows) {
  const { network } = useSaved()
  const places = [...PLACES[network], SOLANA[network]].flatMap(({ id }) => {
    const by = at[id]
    return by ? [{ id, by }] : []
  })
  const all = useQueries({ queries: places.map((p) => holdsQuery(network, p.id, p.by)) })
  const waited = useWaited(ENOUGH)
  const has = places.flatMap((p, i) => {
    const its = all[i]?.data
    return its ? [{ id: p.id, ...its }] : []
  })
  const rich = has.filter((h) => h.units > 0n).sort((a, b) => Number(b.units - a.units))
  const silent = places.flatMap((p, i) => (all[i]?.isError ? [{ id: p.id, again: all[i].refetch }] : []))
  const over = all.every((q) => !q.isPending)
  const ready = over || (waited && rich.length > 0)
  return { places, has, rich, silent, ready, asks: all.some((q) => q.isFetching) }
}

/** From the smallest unit of what fees are paid with to Circle's, never less than it is. */
const inCircles = (fuel: bigint) => (fuel + 10n ** 12n - 1n) / 10n ** 12n
/**
 * What of it can leave. Where dollars pay the network's own fee, some have to stay. `dry`: there isn't enough of whatever
 * else pays it. In Circle's units.
 */
export function useMost(from: OtherId | undefined, its?: { units: bigint; fuel: bigint }) {
  const { network } = useSaved()
  const fees = useQuery({ ...feesQuery(network, from ?? 'base'), enabled: !!from })
  const fuel = from ? placeAt(network, from).fees : ''
  const stays = fuel === 'USDC' ? inCircles(fees.data ?? 0n) : 0n
  return {
    ...{ fuel, stays, most: its && its.units > stays ? its.units - stays : 0n },
    /** What stays isn't known yet. */
    waits: fuel === 'USDC' && fees.data === undefined,
    dry: !!its && fuel !== 'USDC' && fees.data !== undefined && its.fuel < fees.data,
  }
}

/** They picked another of its addresses in there. Then it's that one's money we're looking at. */
export function useSwitched({ their, at }: Partial<Written>, id: string) {
  const { network } = useSaved()
  useEffect(() => {
    // Our server looks at the one on a phone, right before it's asked.
    if (!their || !at || their.phone) return
    return onSwitch(network, their, (now) => {
      if (!now) writeFlow(id, { at: undefined, their: undefined })
      else if (!isAlike(now, at)) writeFlow(id, { at: now, from: undefined, amount: '' })
    })
  }, [network, their, at, id])
}
/** It brings the whole of Stellar's own library with it, for one key. Only these few ever need it. */
const solana = () => import('@stillmine/core/across/bring-solana')

/** `units`: in Circle's. `onSent`: it has left, or only its own network can say whether it has. */
export function useBringing({
  f,
  from,
  by,
  units,
  onSent,
}: {
  f: Written
  from: OtherId
  by: string
  units: bigint
  onSent: (id: string) => void
}) {
  const { network, id, owner, guard } = useSaved()
  const { server } = useAroundWallet()
  const here = useWhileHere()
  const [asking, setAsking] = useState<{ at: Bringing; twice: boolean; stop: AbortController }>()
  const [silent, setSilent] = useState(false)
  const [problem, setProblem] = useState<string>()
  const [gone, setGone] = useState(false)
  const [busy, setBusy] = useState(false)
  const pressed = busy || !!asking
  const still = pressed && { refetchInterval: false as const, refetchOnWindowFocus: false }
  const way = useQuery({ ...wayQuery(network, from, units), ...still })
  const held = useQuery({ ...holdsQuery(network, from, by), ...still })
  useSwitched(f, id)

  const place = OTHERS[from].name
  const { name } = f.their
  const known = way.data
  const twice = !!held.data && held.data.allowed < units

  /** `again`: our server was asking for it already when a phone threw this page away. */
  const bring = async (again?: Flow['asked']) => {
    const quick = again?.quick ?? known?.quick
    if (quick === undefined || (!again && !known)) return
    const page = here()
    const stop = new AbortController()
    setBusy(true)
    setProblem(undefined)
    const say = { id: f.id, owner, guard, from, by, units: `${units}` }
    const on = (at: Bringing) => setAsking({ at, twice: again?.twice ?? twice, stop })
    try {
      const { kin, sol, phone } = f.their
      let hash = ''
      if (phone) {
        // A page that's gone stops following. The next one picks it up, and it goes on without either.
        const signal = AbortSignal.any([stop.signal, page])
        const line = { server, network, phone: phone.id, id: f.id, on, signal, silent: setSilent }
        if (known && !again) {
          const { by: _, ...asks } = say
          await askThere(line, { ...asks, quick, most: `${known.most}` })
          writeFlow(id, { asked: { quick, twice } })
          on('moving')
        }
        hash = await follow(line)
      } else if (known) {
        const announce = (p: Announced) => server.announce(network, p)
        const asks = { network, say, way: known, signal: stop.signal, announce, on }
        if (from !== 'solana') hash = kin ? await bringHere({ ...asks, from, wallet: kin }) : ''
        else if (sol) hash = await (await solana()).bringFromSolana({ ...asks, wallet: sol })
      }
      keep({ ...say, quick, hash, network })
      // Whatever became of this page, our server looks for it from here.
      void server.sent(network, say.id, hash).catch(() => undefined)
      if (!page.aborted) onSent(say.id)
      writeFlow(id)
    } catch (e) {
      if (page.aborted || stop.signal.aborted) return
      setAsking(undefined)
      setSilent(false)
      setBusy(false)
      writeFlow(id, { asked: undefined })
      // They were asked to send it, and what came back says neither yes nor no. Only their network knows.
      if ((e as OtherError).why === 'unsure') {
        onSent(say.id)
        return writeFlow(id)
      }
      setProblem(whyNot(e, name, place, placeAt(network, from).fees))
      setGone((e as OtherError).why === 'gone')
      void held.refetch()
    }
  }

  const { asked } = f
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, for a page that was thrown away while it was asked.
  useEffect(() => {
    if (asked) void bring(asked)
  }, [])

  const stop = () => {
    if (!asking) return
    const { phone } = f.their
    asking.stop.abort()
    if (phone) void server.phones.stop(network, phone.id).catch(() => undefined)
    // Its question may still be open somewhere, and a late yes would send it. Our server keeps looking for that one, so
    // another try gets a number of its own.
    writeFlow(id, { asked: undefined, ...((asking.at === 'sending' || phone) && { id: newId() }) })
    setAsking(undefined)
    setSilent(false)
    setBusy(false)
    void held.refetch()
  }
  return {
    ...{ way, held, known, twice, asking, silent, problem, gone, busy, bring, stop },
    soon: !!known && isSoon(from, known.quick),
    /** The least that lands here, in Stellar's units. */
    least: known && toStellar(units - known.most),
    away: way.isError || held.isError,
    again: () => [void way.refetch(), void held.refetch()],
  }
}

/** What to do now, and what comes after it. */
export function askingSays({
  at,
  twice,
  from,
  name,
  amount,
  phone,
}: {
  at: Bringing
  twice: boolean
  from: OtherId
  name: string
  amount: string
  phone: boolean
}): [title: string, note: string] {
  const place = OTHERS[from].name
  const sol = from === 'solana'
  if (at === 'moving' && phone) return [t`Asking ${name}`, t`Open it on your phone.`]
  if (at === 'moving' && !sol) return [t`Say yes in ${name}`, t`It has to be on ${place} for this.`]
  if (at === 'allowing')
    return [t`Say yes in ${name}`, t`This one lets Circle take ${amount}. Nothing moves yet.`]
  if (at === 'allowed') return [t`Waiting for ${place}`, t`Then ${name} asks once more. Keep this open.`]
  // Their yes is only a paper there, and somebody has to hand it in: this page, or our server.
  if (at === 'signed')
    return [t`Waiting for ${place}`, phone ? t`You can close this.` : t`Keep this open until it has left.`]
  return [
    twice ? t`Now say yes to send it` : t`Say yes in ${name}`,
    !sol
      ? t`After that you can close this.`
      : phone
        ? t`Answer within 30 seconds. After that you can close this.`
        : t`Answer within 30 seconds, and keep this open.`,
  ]
}
